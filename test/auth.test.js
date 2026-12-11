import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createAuthService } from '../src/services/authService.js';
import { hashPassword, verifyPassword } from '../src/lib/password.js';
import { signToken, verifyToken } from '../src/lib/token.js';
import { requireRole, requireUser } from '../src/http/guards.js';

process.env.AUTH_TOKEN_SECRET = 'build-7-auth-test-secret';

test('password hashes are salted and never equal the plaintext', async () => {
  const first = await hashPassword('correct-horse');
  const second = await hashPassword('correct-horse');
  assert.notEqual(first, 'correct-horse');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('correct-horse', first), true);
  assert.equal(await verifyPassword('wrong-pass', first), false);
});

test('signup, duplicate email, login, and invalid credentials behave consistently', async () => {
  const repository = createMemoryRepository();
  const auth = createAuthService(repository);
  const created = await auth.signup({ email: 'User@Example.com', password: 'password-123' });
  assert.equal(created.user.email, 'user@example.com');
  assert.equal(Object.hasOwn(created.user, 'passwordHash'), false);
  assert.equal((await repository.getUserByEmail('user@example.com')).passwordHash.includes('password-123'), false);
  await assert.rejects(() => auth.signup({ email: 'user@example.com', password: 'password-123' }), (error) => error.code === 'EMAIL_TAKEN');
  const loggedIn = await auth.login({ email: 'USER@example.com', password: 'password-123' });
  assert.equal(loggedIn.user.id, created.user.id);
  async function rejected(action) {
    try { await action(); return undefined; } catch (error) { return error; }
  }
  const wrong = await rejected(() => auth.login({ email: 'user@example.com', password: 'wrong-pass' }));
  const unknown = await rejected(() => auth.login({ email: 'unknown@example.com', password: 'wrong-pass' }));
  assert.equal(wrong.code, 'INVALID_CREDENTIALS');
  assert.equal(unknown.code, wrong.code);
  assert.equal(unknown.message, wrong.message);
});

test('login propagates repository errors instead of converting them to invalid credentials', async () => {
  const repositoryError = new Error('database unavailable');
  const auth = createAuthService({ getUserByEmail: async () => { throw repositoryError; } });
  await assert.rejects(() => auth.login({ email: 'user@example.com', password: 'password-123' }), (error) => error === repositoryError);
});

test('token signing rejects invalid identities, roles, and times', () => {
  assert.throws(() => signToken({ userId: '', role: 'attendee' }), (error) => error.code === 'VALIDATION');
  assert.throws(() => signToken({ userId: 'user-1', role: 'admin' }), (error) => error.code === 'VALIDATION');
  assert.throws(() => signToken({ userId: 'user-1', role: 'attendee' }, { now: 'now' }), (error) => error.code === 'VALIDATION');
  assert.throws(() => signToken({ userId: 'user-1', role: 'attendee' }, { now: Number.MAX_SAFE_INTEGER, expiresInSeconds: 1 }), (error) => error.code === 'VALIDATION');
});

test('token verification rejects malformed claims with unauthenticated errors', () => {
  function tokenWithPayload(payload) {
    const encodedHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const unsigned = `${encodedHeader}.${encodedPayload}`;
    const signature = createHmac('sha256', process.env.AUTH_TOKEN_SECRET).update(unsigned).digest('base64url');
    return `${unsigned}.${signature}`;
  }
  for (const payload of [null, [], { userId: '', role: 'attendee', iat: 100, exp: 200 },
    { userId: 'user-1', role: 'admin', iat: 100, exp: 200 },
    { userId: 'user-1', role: 'attendee', iat: 101, exp: 200 },
    { userId: 'user-1', role: 'attendee', iat: 100, exp: 100 }]) {
    assert.throws(() => verifyToken(tokenWithPayload(payload), { now: 100 }), (error) => error.code === 'UNAUTHENTICATED');
  }
});

test('bearer tokens reject missing, edited, expired, and wrong-role requests', () => {
  const token = signToken({ userId: 'attendee-1', role: 'attendee' });
  const request = { headers: { authorization: `Bearer ${token}` } };
  assert.equal(requireUser(request).userId, 'attendee-1');
  assert.throws(() => requireUser({ headers: {} }), (error) => error.code === 'UNAUTHENTICATED');
  assert.throws(() => verifyToken(`${token.slice(0, -1)}x`, { now: 100 }), (error) => error.code === 'UNAUTHENTICATED');
  const expired = signToken({ userId: 'attendee-1', role: 'attendee' }, { now: 100, expiresInSeconds: 60 });
  assert.throws(() => verifyToken(expired, { now: 161 }), (error) => error.code === 'UNAUTHENTICATED');
  assert.throws(() => requireRole(request, 'organizer'), (error) => error.code === 'FORBIDDEN');
});
