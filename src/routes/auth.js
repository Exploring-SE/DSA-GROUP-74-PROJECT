import { requireUser } from '../http/guards.js';

export function registerAuthRoutes(router, authService) {
  router.register('POST', '/api/auth/signup', async ({ request: context }) => ({
    statusCode: 201,
    body: await authService.signup(context.body ?? {}),
  }));
  router.register('POST', '/api/auth/login', async ({ request: context }) => ({
    statusCode: 200,
    body: await authService.login(context.body ?? {}),
  }));
  router.register('GET', '/api/auth/me', async ({ request: context }) => ({
    statusCode: 200,
    body: await authService.me(requireUser(context.request).userId),
  }));
}
