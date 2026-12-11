const TOKEN_KEY = 'afterglow.auth.token';
const USER_KEY = 'afterglow.auth.user';

export function getToken() { return globalThis.localStorage?.getItem(TOKEN_KEY) ?? null; }
export function getSessionUser() {
  const value = globalThis.localStorage?.getItem(USER_KEY);
  if (!value) return null;
  try { return JSON.parse(value); } catch { return null; }
}
export function setSession(token, user) {
  globalThis.localStorage?.setItem(TOKEN_KEY, token);
  globalThis.localStorage?.setItem(USER_KEY, JSON.stringify(user));
}
export function clearSession() {
  globalThis.localStorage?.removeItem(TOKEN_KEY);
  globalThis.localStorage?.removeItem(USER_KEY);
}
