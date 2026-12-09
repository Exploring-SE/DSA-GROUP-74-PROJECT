import test from 'node:test';
import assert from 'node:assert/strict';
import { createRouter } from '../src/http/router.js';

test('dispatches a registered route when method and path match', () => {
  const router = createRouter();
  router.register('GET', '/health', () => ({ status: 'ok' }));

  assert.deepEqual(router.dispatch('GET', '/health'), { status: 'ok' });
});

test('extracts a dynamic route parameter', () => {
  const router = createRouter();
  router.register('GET', '/events/:id', ({ params }) => params.id);

  assert.equal(router.dispatch('GET', '/events/event-123'), 'event-123');
});

test('does not match a route registered for another method', () => {
  const router = createRouter();
  router.register('GET', '/health', () => 'matched');

  assert.equal(router.dispatch('POST', '/health'), null);
});

test('returns null for an unknown route', () => {
  const router = createRouter();
  router.register('GET', '/health', () => 'matched');

  assert.equal(router.dispatch('GET', '/missing'), null);
});

test('handles malformed encoded parameters without throwing', () => {
  const router = createRouter();
  router.register('GET', '/events/:id', ({ params }) => params.id);

  assert.doesNotThrow(() => router.dispatch('GET', '/events/%E0%A4%A'));
  assert.equal(router.dispatch('GET', '/events/%E0%A4%A'), null);
});

test('matches paths consistently with a trailing slash', () => {
  const router = createRouter();
  router.register('GET', '/health/', () => 'matched');

  assert.equal(router.dispatch('GET', '/health'), 'matched');
  assert.equal(router.dispatch('GET', '/health/'), 'matched');
});
