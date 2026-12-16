// Same-origin by default in production (Vercel proxies /api/* to the backend).
// In local dev, default to the local backend unless VITE_API_BASE_URL is set.
const configuredBaseUrl =
  import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.DEV ? 'http://localhost:8000' : '');
export const API_BASE_URL = configuredBaseUrl.replace(/\/+$/, '');

const CSRF_COOKIE_NAME = 'mtg_csrf_token';

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function getCsrfToken(): string | null {
  return readCookie(CSRF_COOKIE_NAME);
}

function csrfHeaders(): HeadersInit {
  const token = getCsrfToken();
  return token ? { 'X-CSRF-Token': token } : {};
}

let csrfInFlight: Promise<void> | null = null;

async function ensureCsrf(): Promise<void> {
  if (getCsrfToken()) return;
  if (!csrfInFlight) {
    csrfInFlight = (async () => {
      try {
        await fetch(`${API_BASE_URL}/api/v1/auth/csrf`, { credentials: 'include' });
      } catch {
        // The actual request will surface a clear connection error.
      }
    })().finally(() => {
      csrfInFlight = null;
    });
  }
  return csrfInFlight;
}

let refreshInFlight: Promise<boolean | null> | null = null;

function refreshSession(): Promise<boolean | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        await ensureCsrf();
        const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: csrfHeaders(),
        });
        return response.ok;
      } catch {
        // Distinguish a transport failure from a rejected refresh (401).
        return null;
      }
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

function safeMessage(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const obj = body as { detail?: unknown; errors?: unknown };
  const errors = Array.isArray(obj.errors) ? obj.errors : [];
  for (const entry of errors) {
    if (!entry || typeof entry !== 'object') continue;
    const err = entry as { loc?: unknown; msg?: unknown };
    if (typeof err.msg !== 'string' || !err.msg) continue;
    const loc = Array.isArray(err.loc)
      ? err.loc.filter((part): part is string => typeof part === 'string' && part !== 'body')
      : [];
    const field = loc.join('.');
    const msg = err.msg.replace(/\s+/g, ' ').slice(0, 200);
    return field ? `${field}: ${msg}` : msg;
  }
  if (typeof obj.detail === 'string' && obj.detail && obj.detail !== 'Request validation failed') {
    return obj.detail.slice(0, 200);
  }
  return fallback;
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  await ensureCsrf();

  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = getCsrfToken();
    if (csrf) headers.set('X-CSRF-Token', csrf);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      method,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError('Unable to reach the server. Please try again later.', 0);
  }

  if (
    response.status === 401 &&
    retry &&
    !path.startsWith('/api/v1/auth/refresh') &&
    !path.startsWith('/api/v1/auth/login') &&
    !path.startsWith('/api/v1/auth/register')
  ) {
    const refreshed = await refreshSession();
    if (refreshed === true) return request<T>(path, init, false);
    if (refreshed === null) {
      throw new ApiError('Unable to reach the server. Please try again later.', 0);
    }
    throw new ApiError('Session expired. Please sign in again.', 401);
  }

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    throw new ApiError(
      safeMessage(body, `Request failed (${response.status}).`),
      response.status,
      body,
    );
  }

  return body as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
