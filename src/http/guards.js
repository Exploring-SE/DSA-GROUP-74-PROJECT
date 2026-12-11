import { DomainError } from '../domain/errors.js';
import { verifyToken } from '../lib/token.js';

export function requireUser(request) {
  const header = request?.headers?.authorization;
  if (typeof header !== 'string' || !/^Bearer\s+\S+$/i.test(header)) {
    throw new DomainError('A bearer token is required.', 'UNAUTHENTICATED');
  }
  return verifyToken(header.replace(/^Bearer\s+/i, '').trim());
}

export function requireRole(request, role) {
  const user = requireUser(request);
  if (user.role !== role) {
    throw new DomainError('You are not allowed to perform this action.', 'FORBIDDEN');
  }
  return user;
}
