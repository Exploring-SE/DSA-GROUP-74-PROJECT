import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRouter } from './router.js';
import { createMemoryRepository } from '../repositories/memory.js';
import { createMockPaymentGateway } from '../lib/mockPaymentGateway.js';
import { createEventService } from '../services/eventService.js';
import { createBookingService } from '../services/bookingService.js';
import { createAuthService } from '../services/authService.js';
import { createWaitlistService } from '../services/waitlistService.js';
import { createSeatService } from '../services/seatService.js';
import { requireRole } from './guards.js';
import { registerAuthRoutes } from '../routes/auth.js';
import { DomainError } from '../domain/errors.js';
import { signTicketToken } from '../lib/ticketToken.js';
import { createCheckinService } from '../services/checkinService.js';
import { createRateLimiter } from '../lib/rateLimit.js';
import { applySecurityHeaders } from './securityHeaders.js';
import { createClock } from '../lib/clock.js';

const DEFAULT_PUBLIC_DIRECTORY = fileURLToPath(new URL('../../public/', import.meta.url));
const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(response, statusCode, body) {
  const payload = JSON.stringify(body);
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  response.end(payload);
}

function sendError(response, statusCode, code, message, fields = {}) {
  sendJson(response, statusCode, { error: { code, message, ...fields } });
}

function statusForError(error) {
  if (['AUTH_REQUIRED', 'UNAUTHENTICATED', 'INVALID_CREDENTIALS'].includes(error?.code)) return 401;
  if (error?.code === 'FORBIDDEN') return 403;
  if (error?.code === 'NOT_FOUND') return 404;
  if (error?.code === 'PAYMENT_DECLINED') return 402;
  if (error?.code === 'BODY_TOO_LARGE') return 413;
  if (error?.code === 'EMAIL_TAKEN') return 409;
  if (['INVALID_STATE', 'INVALID_TRANSITION', 'SOLD_OUT', 'ALREADY_CANCELLED', 'NOT_SOLD_OUT', 'ALREADY_ON_WAITLIST', 'OFFER_EXPIRED', 'BOOKING_EXPIRED', 'REFUND_FAILED', 'REFUND_IN_PROGRESS'].includes(error?.code)) return 409;
  if (['VALIDATION', 'INVALID'].includes(error?.code)) return 400;
  if (['DUPLICATE', 'WRONG_EVENT', 'UNPAID', 'CANCELLED', 'REFUNDED'].includes(error?.code)) return 409;
  return 500;
}

function requireBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new DomainError('Request body must be an object.', 'VALIDATION');
  }
  return body;
}

function parseSearchOptions(searchParams) {
  const criteria = {};
  for (const key of ['q', 'city', 'from', 'to']) {
    if (searchParams.has(key)) criteria[key] = searchParams.get(key);
  }

  if (searchParams.has('maxPriceCents')) {
    criteria.maxPriceCents = Number(searchParams.get('maxPriceCents'));
  }

  if (searchParams.has('onlyAvailable')) {
    const value = searchParams.get('onlyAvailable');
    if (value !== 'true' && value !== 'false') {
      throw new DomainError('onlyAvailable must be true or false.', 'VALIDATION');
    }
    criteria.onlyAvailable = value === 'true';
  }

  return {
    criteria,
    sortBy: searchParams.get('sort') ?? 'date',
  };
}

async function readJsonBody(request) {
  const contentType = request.headers['content-type'] ?? '';
  if (!contentType.toLowerCase().includes('application/json')) return undefined;

  const chunks = [];
  let byteCount = 0;
  // Keep the connection open long enough to send the error when the limit is hit.
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    byteCount += chunk.length;
    if (byteCount > 64 * 1024) {
      request.resume();
      throw new DomainError('JSON request body exceeds 64 KiB.', 'BODY_TOO_LARGE');
    }
    chunks.push(chunk);
  }
  const rawBody = Buffer.concat(chunks, byteCount).toString('utf8');
  if (rawBody.trim() === '') return undefined;

  try {
    return JSON.parse(rawBody);
  } catch {
    const error = new Error('Request body must contain valid JSON.');
    error.code = 'INVALID_JSON';
    throw error;
  }
}

function isInsideDirectory(directory, candidate) {
  return candidate === directory || candidate.startsWith(directory + path.sep);
}

async function serveStaticFile(response, publicDirectory, requestPath) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(requestPath);
  } catch {
    sendError(response, 400, 'INVALID_PATH', 'The requested path is invalid.');
    return;
  }

  let publicRoot;
  try {
    publicRoot = await fs.realpath(publicDirectory);
  } catch {
    sendError(response, 404, 'NOT_FOUND', 'The requested resource was not found.');
    return;
  }

  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.slice(1);
  const candidatePath = path.resolve(publicRoot, relativePath);
  if (!isInsideDirectory(publicRoot, candidatePath)) {
    sendError(response, 404, 'NOT_FOUND', 'The requested resource was not found.');
    return;
  }

  let actualPath;
  try {
    actualPath = await fs.realpath(candidatePath);
    const fileStats = await fs.stat(actualPath);
    if (!fileStats.isFile() || !isInsideDirectory(publicRoot, actualPath)) throw new Error('Not a public file.');

    const content = await fs.readFile(actualPath);
    response.writeHead(200, {
      'Content-Type': CONTENT_TYPES[path.extname(actualPath).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': content.byteLength,
    });
    response.end(content);
  } catch {
    sendError(response, 404, 'NOT_FOUND', 'The requested resource was not found.');
  }
}

function configuredLimit(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const limit = Number(raw);
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error(`${name} must be a positive integer.`);
  return limit;
}

export function createApp({
  publicDirectory = DEFAULT_PUBLIC_DIRECTORY,
  repository,
  paymentGateway,
  eventService,
  bookingService,
  authService,
  waitlistService,
  seatService,
  loginLimit = createRateLimiter({ limit: configuredLimit('LOGIN_RATE_LIMIT', 10) }),
  checkinLimit = createRateLimiter({ limit: configuredLimit('CHECKIN_RATE_LIMIT', 120) }),
  clock = createClock(),
} = {}) {
  const dataRepository = repository ?? createMemoryRepository();
  const events = eventService ?? createEventService(dataRepository);
  const auth = authService ?? createAuthService(dataRepository);
  const waitlists = waitlistService ?? createWaitlistService(dataRepository);
  const seats = seatService ?? createSeatService(dataRepository, clock);
  const bookings = bookingService ?? createBookingService(
    dataRepository,
    paymentGateway ?? createMockPaymentGateway(),
    clock,
    seats,
  );
  const checkin = createCheckinService(dataRepository);
  const router = createRouter();
  registerAuthRoutes(router, auth);
  router.register('GET', '/health', () => ({ statusCode: 200, body: { status: 'ok' } }));

  router.register('POST', '/api/events', async ({ request: context }) => {
    return {
      statusCode: 201,
      body: await events.createEvent(
        requireBody(context.body),
        requireRole(context.request, 'organizer').userId,
      ),
    };
  });
  router.register('POST', '/api/events/:id/tiers', async ({ request: context, params }) => {
    const user = requireRole(context.request, 'organizer');
    return { statusCode: 201, body: await events.addTier(params.id, requireBody(context.body), user.userId) };
  });
  router.register('POST', '/api/events/:id/publish', async ({ request: context, params }) => {
    return {
      statusCode: 200,
      body: await events.publishEvent(params.id, requireRole(context.request, 'organizer').userId),
    };
  });
  router.register('POST', '/api/events/:id/unpublish', async ({ request: context, params }) => {
    return {
      statusCode: 200,
      body: await events.unpublishEvent(params.id, requireRole(context.request, 'organizer').userId),
    };
  });
  router.register('GET', '/api/events/:id', async ({ params }) => ({
  statusCode: 200,
  body: await events.getEvent(params.id),
  }));
  router.register('GET', '/api/events', async ({ path }) => {
    const requestUrl = new URL(path, 'http://localhost');
    const { criteria, sortBy } = parseSearchOptions(requestUrl.searchParams);
    return { statusCode: 200, body: await events.listEvents(criteria, sortBy) };
  });
  router.register('POST', '/api/bookings', async ({ request: context }) => ({
    statusCode: 201,
    body: await bookings.createBooking({
      ...requireBody(context.body),
      userId: requireRole(context.request, 'attendee').userId,
    }),
  }));
  router.register('GET', '/api/bookings', async ({ request: context }) => ({
    statusCode: 200,
    body: await bookings.listBookings(requireRole(context.request, 'attendee').userId),
  }));
  router.register('GET', '/api/bookings/:reference/ticket', async ({ request: context, params }) => {
    const user = requireRole(context.request, 'attendee');
    const booking = await dataRepository.getBookingByReference(params.reference);
    if (!booking || booking.userId !== user.userId) {
      throw new DomainError('Booking was not found.', 'NOT_FOUND');
    }
    if (booking.status !== 'paid') {
      throw new DomainError('A paid, unused booking is required.', 'INVALID_STATE');
    }
    return { statusCode: 200, body: { token: signTicketToken(booking.reference) } };
  });
  router.register('POST', '/api/checkin', async ({ request: context }) => {
    requireRole(context.request, 'staff');
    return { statusCode: 200, body: await checkin.checkIn(requireBody(context.body)) };
  });
  router.register('POST', '/api/bookings/:reference/pay', async ({ request: context, params }) => ({
    statusCode: 200,
    body: await bookings.payBooking(
      params.reference,
      requireRole(context.request, 'attendee').userId,
      requireBody(context.body),
    ),
  }));
  router.register('POST', '/api/bookings/:reference/cancel', async ({ request: context, params }) => ({
    statusCode: 200,
    body: await bookings.cancelBooking(params.reference, requireRole(context.request, 'attendee').userId),
  }));
  router.register('POST', '/api/waitlist', async ({ request: context }) => ({
    statusCode: 201,
    body: await waitlists.joinWaitlist({
      ...requireBody(context.body),
      userId: requireRole(context.request, 'attendee').userId,
    }),
  }));
  router.register('GET', '/api/waitlist/offers', async ({ request: context }) => {
    const user = requireRole(context.request, 'attendee');
    if (typeof dataRepository.listWaitlistOffersForUser === 'function') {
      return {
        statusCode: 200,
        body: await dataRepository.listWaitlistOffersForUser(user.userId),
      };
    }
    const offers = typeof dataRepository.listWaitlistOffers === 'function'
      ? await dataRepository.listWaitlistOffers()
      : [];
    return {
      statusCode: 200,
      body: offers.filter((offer) => offer.userId === user.userId),
    };
  });
  router.register('POST', '/api/waitlist/offers/:offerId/accept', async ({ request: context, params }) => ({
    statusCode: 200,
    body: await seats.acceptOffer(
      params.offerId,
      requireRole(context.request, 'attendee').userId,
    ),
  }));
  router.register('POST', '/api/waitlist/:offerId/accept', async ({ request: context, params }) => ({
    statusCode: 200,
    body: await seats.acceptOffer(
      params.offerId,
      requireRole(context.request, 'attendee').userId,
    ),
  }));

  return createServer(async (request, response) => {
    applySecurityHeaders(response);
    try {
      const requestUrl = new URL(request.url ?? '/', 'http://localhost');
      const routePath = (request.url ?? '/').split(/[?#]/, 1)[0].replace(/\/+$/, '');
      if (routePath.startsWith('/api/')) response.setHeader('Cache-Control', 'no-store');
      if (request.method === 'POST') {
        const limiter = routePath === '/api/auth/login' ? loginLimit
          : routePath === '/api/checkin' ? checkinLimit : undefined;
        if (limiter) {
          const result = limiter(request.socket.remoteAddress);
          if (!result.allowed) {
            response.setHeader('Retry-After', result.retryAfter);
            request.resume();
            sendError(response, 429, 'RATE_LIMITED', 'Too many attempts. Try again later.');
            return;
          }
        }
      }
      const body = await readJsonBody(request);
      const routeResponse = await router.dispatch(request.method ?? '', request.url ?? '/', {
        request,
        body,
      });

      if (routeResponse !== null) {
        sendJson(response, routeResponse.statusCode ?? 200, routeResponse.body ?? {});
        return;
      }

      if (requestUrl.pathname.startsWith('/api')) {
        sendError(response, 404, 'NOT_FOUND', 'The requested API route was not found.');
        return;
      }

      await serveStaticFile(response, path.resolve(publicDirectory), requestUrl.pathname);
    } catch (error) {
      if (error?.code === 'INVALID_JSON') {
        sendError(response, 400, error.code, error.message);
        return;
      }

      const statusCode = statusForError(error);
      sendError(
        response,
        statusCode,
        statusCode === 500 ? 'INTERNAL_ERROR' : error.code,
        statusCode === 500 ? 'An internal server error occurred.' : error.message,
        error?.code === 'DUPLICATE' ? { checkedInAt: error.checkedInAt } : {},
      );
    }
  });
}
