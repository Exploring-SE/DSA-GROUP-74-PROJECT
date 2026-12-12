import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

const HEADER = { alg: 'HS256', typ: 'JWT' };
const ALLOWED_ROLES = new Set(['attendee', 'organizer', 'staff']);

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function secret() {
  const value = process.env.AUTH_TOKEN_SECRET;
  if (!value) throw new DomainError('AUTH_TOKEN_SECRET is not configured.', 'CONFIGURATION');
  return value;
}

export function assertTokenSecret() {
  secret();
}

function signature(input) {
  return createHmac('sha256', secret()).update(input).digest('base64url');
}

export function signToken({ userId, role } = {}, { expiresInSeconds = 3600, now = Math.floor(Date.now() / 1000) } = {}) {
  if (typeof userId !== 'string' || userId.trim() === '' || !ALLOWED_ROLES.has(role)) {
    throw new DomainError('Token identity is invalid.', 'VALIDATION');
  }
  if (!Number.isSafeInteger(now)) {
    throw new DomainError('Token time is invalid.', 'VALIDATION');
  }
  if (!Number.isSafeInteger(expiresInSeconds) || expiresInSeconds < 1) {
    throw new DomainError('Token expiry must be a positive whole number of seconds.', 'VALIDATION');
  }
  if (!Number.isSafeInteger(now + expiresInSeconds)) {
    throw new DomainError('Token expiry is invalid.', 'VALIDATION');
  }
  const payload = { userId, role, iat: now, exp: now + expiresInSeconds };
  const encodedHeader = encode(HEADER);
  const encodedPayload = encode(payload);
  const input = `${encodedHeader}.${encodedPayload}`;
  return `${input}.${signature(input)}`;
}

export function verifyToken(token, { now = Math.floor(Date.now() / 1000) } = {}) {
  if (typeof token !== 'string') throw new DomainError('Bearer token is required.', 'UNAUTHENTICATED');
  const parts = token.split('.');
  if (parts.length !== 3) throw new DomainError('Bearer token is invalid.', 'UNAUTHENTICATED');

  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new DomainError('Bearer token is invalid.', 'UNAUTHENTICATED');
  }

  if (header?.alg !== 'HS256' || header?.typ !== 'JWT') {
    throw new DomainError('Bearer token is invalid.', 'UNAUTHENTICATED');
  }

  let expected;
  let actual;
  try {
    expected = Buffer.from(signature(`${parts[0]}.${parts[1]}`), 'base64url');
    actual = Buffer.from(parts[2], 'base64url');
  } catch {
    throw new DomainError('Bearer token is invalid.', 'UNAUTHENTICATED');
  }
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new DomainError('Bearer token is invalid.', 'UNAUTHENTICATED');
  }
  if (payload === null || Array.isArray(payload) || typeof payload !== 'object' ||
      typeof payload.userId !== 'string' || payload.userId.trim() === '' ||
      !ALLOWED_ROLES.has(payload.role) ||
      !Number.isSafeInteger(payload.iat) || !Number.isSafeInteger(payload.exp) ||
      !Number.isSafeInteger(now) || payload.iat > now || payload.exp <= payload.iat || payload.exp <= now) {
    throw new DomainError('Bearer token is expired or invalid.', 'UNAUTHENTICATED');
  }
  return payload;
}
