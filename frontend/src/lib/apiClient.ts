import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL ?? '';
export const API_BASE_URL = configuredBaseUrl.replace(/\/+$/, '');

const CSRF_COOKIE_NAME = 'mtg_csrf_token';

/** Fired when a rejected token refresh means the session can no longer be recovered. */
export const SESSION_EXPIRED_EVENT = 'mtg:session-expired';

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

type RetryableConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
  _skipCsrf?: boolean;
};

const _api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

let csrfInFlight: Promise<void> | null = null;

function ensureCsrf(): Promise<void> {
  if (getCsrfToken()) return Promise.resolve();
  if (!csrfInFlight) {
    csrfInFlight = (async () => {
      try {
        await _api.get('/api/v1/auth/csrf', { _skipCsrf: true } as any);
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
        await _api.post('/api/v1/auth/refresh');
        return true;
      } catch (err) {
        // Distinguish a transport failure from a rejected refresh (401).
        if (err instanceof ApiError && err.status === 0) return null;
        return false;
      }
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

_api.interceptors.request.use(
  async (config) => {
    const retryable = config as RetryableConfig;
    if (!retryable._skipCsrf) {
      await ensureCsrf();
    }

    const method = (retryable.method ?? 'get').toUpperCase();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const csrf = getCsrfToken();
      if (csrf) retryable.headers.set('X-CSRF-Token', csrf);
      else retryable.headers.delete('X-CSRF-Token');

      const isFormData = typeof FormData !== 'undefined' && retryable.data instanceof FormData;
      if (
        retryable.data !== undefined &&
        retryable.data !== null &&
        !isFormData &&
        !retryable.headers.has('Content-Type')
      ) {
        retryable.headers.set('Content-Type', 'application/json');
      }
    }
    return retryable;
  },
  (error) => Promise.reject(error),
);

_api.interceptors.response.use(
  (response) => response.data,
  async (error: AxiosError) => {
    const config = error.config as RetryableConfig | undefined;
    const status = error.response?.status ?? 0;

    if (status === 401 && config && !config._retry) {
      const path = config.url ?? '';
      const skipRefresh =
        path.startsWith('/api/v1/auth/refresh') ||
        path.startsWith('/api/v1/auth/login') ||
        path.startsWith('/api/v1/auth/register') ||
        path.startsWith('/api/v1/auth/csrf');
      if (!skipRefresh) {
        const refreshed = await refreshSession();
        if (refreshed === true) {
          config._retry = true;
          return _api.request(config);
        }
        if (refreshed === null) {
          throw new ApiError('Unable to reach the server. Please try again later.', 0);
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        }
        throw new ApiError('Session expired. Please sign in again.', 401);
      }
    }

    if (!error.response) {
      throw new ApiError('Unable to reach the server. Please try again later.', 0);
    }

    const body = error.response.data;
    throw new ApiError(
      safeMessage(body, `Request failed (${error.response.status}).`),
      error.response.status,
      body,
    );
  },
);

// Typed wrapper: returns unwrapped data (response.data) to match app usage.
type ApiClient = {
  get<T = any>(url: string, config?: any): Promise<T>;
  post<T = any>(url: string, data?: any, config?: any): Promise<T>;
  put<T = any>(url: string, data?: any, config?: any): Promise<T>;
  patch<T = any>(url: string, data?: any, config?: any): Promise<T>;
  delete<T = any>(url: string, config?: any): Promise<T>;
};

export const api: ApiClient = _api as any;

export const axiosInstance = _api;
