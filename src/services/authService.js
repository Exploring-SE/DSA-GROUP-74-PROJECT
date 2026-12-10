import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signToken } from '../lib/token.js';

export function normalizeEmail(email) {
  if (typeof email !== 'string' || email.trim() === '' || !/^\S+@\S+\.\S+$/.test(email.trim())) {
    throw new DomainError('A valid email is required.', 'VALIDATION');
  }
  return email.trim().toLowerCase();
}

function safeUser(user) {
  return { id: user.id, email: user.email, role: user.role };
}

function invalidCredentials() {
  return new DomainError('Invalid email or password.', 'INVALID_CREDENTIALS');
}

export function createAuthService(repository) {
  return {
    async signup({ email, password } = {}) {
      const normalizedEmail = normalizeEmail(email);
      if (await repository.getUserByEmail(normalizedEmail)) {
        throw new DomainError('That email is already registered.', 'EMAIL_TAKEN');
      }
      const user = await repository.createUser({
        id: newId(),
        email: normalizedEmail,
        passwordHash: await hashPassword(password),
        role: 'attendee',
      });
      return { token: signToken({ userId: user.id, role: user.role }), user: safeUser(user) };
    },

    async login({ email, password } = {}) {
      const user = await repository.getUserByEmail(normalizeEmail(email));
      if (!user || !user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
        throw invalidCredentials();
      }
      return { token: signToken({ userId: user.id, role: user.role }), user: safeUser(user) };
    },

    async me(userId) {
      const user = await repository.getUserById(userId);
      if (!user) throw new DomainError('User was not found.', 'NOT_FOUND');
      return safeUser(user);
    },
  };
}
