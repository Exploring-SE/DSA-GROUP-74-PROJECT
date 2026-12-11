import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

const TOKEN_LIMIT = 512;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

export function assertTicketSecret() {
  const secret = process.env.TICKET_TOKEN_SECRET;
  if (!secret?.trim() || secret === process.env.AUTH_TOKEN_SECRET) {
    throw new DomainError('Set TICKET_TOKEN_SECRET to a separate signing secret.', 'CONFIGURATION');
  }
  return secret;
}

function validPayload(payload) {
  return payload && typeof payload === 'object' && !Array.isArray(payload) &&
    Object.keys(payload).length === 2 && typeof payload.reference === 'string' &&
    /^[A-Za-z0-9_-]{1,80}$/.test(payload.reference) &&
    Number.isSafeInteger(payload.iat) && payload.iat >= 0;
}

export function signTicketToken(reference, iat = Math.floor(Date.now() / 1000)) {
  const payload = { reference, iat };
  if (!validPayload(payload)) throw new DomainError('Invalid ticket data.', 'VALIDATION');
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', assertTicketSecret()).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function invalidTicket() {
  return new DomainError('The ticket token is invalid.', 'INVALID');
}

export function verifyTicketToken(token) {
  if (typeof token !== 'string' || token.length > TOKEN_LIMIT) throw invalidTicket();
  const parts = token.split('.');
  if (parts.length !== 2 || !parts.every((part) => BASE64URL.test(part))) throw invalidTicket();
  const [encoded, signature] = parts;
  // A 32-byte HMAC has 43 unpadded characters with two zero padding bits.
  if (!/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(signature)) throw invalidTicket();
  const actual = Buffer.from(signature, 'base64url');
  const expected = createHmac('sha256', assertTicketSecret()).update(encoded).digest();
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw invalidTicket();

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw invalidTicket();
  }
  if (!validPayload(payload)) throw invalidTicket();
  return payload;
}
