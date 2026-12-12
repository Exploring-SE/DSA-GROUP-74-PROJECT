import { clearSession, getToken, setSession } from './session.js';

const FALLBACK_IMAGES = [
  'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
];

function apiError(body, status) {
  const error = new Error(body?.error?.message ?? `Request failed with status ${status}.`);
  error.code = body?.error?.code ?? 'REQUEST_FAILED';
  error.status = status;
  return error;
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers ?? {});
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(path, { ...options, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) });
  const body = await response.json().catch(() => undefined);
  if (!response.ok) {
    if (response.status === 401) clearSession();
    const error = apiError(body, response.status);
    error.checkedInAt = body?.error?.checkedInAt;
    error.retryAfter = response.headers.get('Retry-After');
    throw error;
  }
  return body;
}

function normalizeEvent(event, index = 0) {
  const tiers = (event.tiers ?? []).map((tier) => ({ ...tier }));
  const available = tiers.reduce((sum, tier) => sum + (tier.available ?? 0), 0);
  const startingPriceCents = tiers.length ? Math.min(...tiers.map((tier) => tier.priceCents)) : null;
  return {
    ...event,
    tiers,
    available,
    startingPriceCents,
    category: event.category ?? 'Live event',
    description: event.description ?? 'A considered night out, ready when you are.',
    imageUrl: event.imageUrl ?? FALLBACK_IMAGES[index % FALLBACK_IMAGES.length],
  };
}

export async function listEvents(options = {}) {
  const params = new URLSearchParams();
  for (const key of ['q', 'city', 'maxPriceCents', 'from', 'to', 'sort']) {
    if (options[key] !== undefined && options[key] !== '') params.set(key, options[key]);
  }
  if (options.onlyAvailable) params.set('onlyAvailable', 'true');
  const events = await request(`/api/events?${params}`);
  return events.map(normalizeEvent);
}

export async function getEvent(eventId) {
  const event = await request(`/api/events/${encodeURIComponent(eventId)}`);
  return normalizeEvent(event);
}

export async function createBooking(details) {
  return request('/api/bookings', { method: 'POST', body: details });
}

export async function pay(reference, payment = {}) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/pay`, { method: 'POST', body: payment });
}

export async function cancelBooking(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/cancel`, { method: 'POST' });
}

export async function joinWaitlist(details) {
  return request('/api/waitlist', { method: 'POST', body: details });
}

export async function getWaitlistOffers() {
  return request('/api/waitlist/offers');
}

export async function acceptWaitlistOffer(offerId) {
  return request(`/api/waitlist/offers/${encodeURIComponent(offerId)}/accept`, { method: 'POST' });
}

export async function getTicketToken(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/ticket`);
}

export async function checkInTicket(details) {
  return request('/api/checkin', { method: 'POST', body: details });
}

export async function getBookings() {
  return request('/api/bookings');
}

export async function signup(credentials) {
  const result = await request('/api/auth/signup', { method: 'POST', body: credentials });
  setSession(result.token, result.user);
  return result;
}

export async function login(credentials) {
  const result = await request('/api/auth/login', { method: 'POST', body: credentials });
  setSession(result.token, result.user);
  return result;
}

export function logout() { clearSession(); }
export async function me() { return request('/api/auth/me'); }
export async function createEvent(details) { return request('/api/events', { method: 'POST', body: details }); }
export async function addTier(eventId, details) { return request(`/api/events/${encodeURIComponent(eventId)}/tiers`, { method: 'POST', body: details }); }
export async function publishEvent(eventId) { return request(`/api/events/${encodeURIComponent(eventId)}/publish`, { method: 'POST' }); }
export async function unpublishEvent(eventId) { return request(`/api/events/${encodeURIComponent(eventId)}/unpublish`, { method: 'POST' }); }
