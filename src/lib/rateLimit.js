const WINDOW_MS = 60_000;
const MAX_CLIENTS = 10_000;

export function createRateLimiter({ limit, windowMs = WINDOW_MS, now = Date.now } = {}) {
  const clients = new Map();
  let nextCleanup = 0;

  return function consume(address) {
    const time = now();
    if (time >= nextCleanup) {
      for (const [client, entry] of clients) {
        if (entry.expiresAt <= time) clients.delete(client);
      }
      nextCleanup = time + windowMs;
    }
    const key = typeof address === 'string' && address.length <= 64 && address
      ? address.replace(/^::ffff:/, '')
      : 'unknown';
    let entry = clients.get(key);
    if (!entry || entry.expiresAt <= time) {
      if (!entry && clients.size >= MAX_CLIENTS) {
        return { allowed: false, retryAfter: Math.ceil(windowMs / 1000) };
      }
      entry = { count: 0, expiresAt: time + windowMs };
      clients.set(key, entry);
    }
    if (entry.count >= limit) {
      return { allowed: false, retryAfter: Math.max(1, Math.ceil((entry.expiresAt - time) / 1000)) };
    }
    entry.count += 1;
    return { allowed: true };
  };
}
