import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL, ApiError, SESSION_EXPIRED_EVENT, api } from '../lib/api';
import { axiosInstance } from '../lib/apiClient';

type MockReply = { data: unknown; status?: number } | Error;
type MockRequest = (
  method: string,
  url: string,
  config: InternalAxiosRequestConfig,
) => MockReply | Promise<MockReply>;

const requestMock = vi.fn<MockRequest>();
const originalAdapter = axiosInstance.defaults.adapter;

function replyOk(data: unknown): MockReply {
  return { data, status: 200 };
}

function replyError(status: number, data: unknown): MockReply {
  return { data, status };
}

const mockAdapter: AxiosAdapter = async (config) => {
  const method = (config.method ?? 'get').toUpperCase();
  const url = `${config.baseURL ?? ''}${config.url ?? ''}`;
  const reply = await requestMock(method, url, config);
  if (reply instanceof Error) throw reply;

  const status = reply.status ?? 200;
  const response: AxiosResponse = {
    data: reply.data,
    status,
    statusText: status >= 200 && status < 300 ? 'OK' : 'Error',
    headers: {},
    config,
    request: {},
  };
  if (status >= 200 && status < 300) return response;
  throw new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, {}, response);
};

beforeEach(() => {
  requestMock.mockReset();
  axiosInstance.defaults.adapter = mockAdapter;
  document.cookie = 'mtg_csrf_token=csrf-123; path=/';
});

afterEach(() => {
  axiosInstance.defaults.adapter = originalAdapter;
  document.cookie = 'mtg_csrf_token=; max-age=0; path=/';
});

describe('API client', () => {
  it('uses the centralized base URL and includes cookies on GET', async () => {
    requestMock.mockResolvedValue(replyOk({ id: 'u1' }));

    const result = await api.get<{ id: string }>('/api/v1/auth/me');

    expect(result.id).toBe('u1');
    const [method, url, config] = requestMock.mock.calls[0];
    expect(url).toBe(`${API_BASE_URL}/api/v1/auth/me`);
    expect(config.baseURL ?? '').toBe(API_BASE_URL);
    expect(method).toBe('GET');
    expect(config.withCredentials).toBe(true);
    expect(config.headers.get('X-CSRF-Token')).toBeUndefined();
  });

  it('sends JSON and the CSRF header on mutations', async () => {
    requestMock.mockResolvedValue(replyOk({ ok: true }));

    await api.post('/api/v1/auth/login', { email: 'a@example.com', password: 'secret1' });

    const [method, url, config] = requestMock.mock.calls[0];
    expect(url).toBe(`${API_BASE_URL}/api/v1/auth/login`);
    expect(method).toBe('POST');
    expect(config.headers.get('Content-Type')).toBe('application/json');
    expect(config.headers.get('X-CSRF-Token')).toBe('csrf-123');
    expect(JSON.parse(config.data as string)).toEqual({
      email: 'a@example.com',
      password: 'secret1',
    });
  });

  it('throws ApiError with the server detail for non-2xx responses', async () => {
    requestMock.mockResolvedValue(replyError(401, { detail: 'Invalid credentials' }));

    await expect(api.post('/api/v1/auth/login', {})).rejects.toMatchObject({
      status: 401,
      message: 'Invalid credentials',
    });
    await expect(api.get('/api/v1/auth/me')).rejects.toBeInstanceOf(ApiError);
  });

  it('surfaces a structured validation message instead of the generic 422 detail', async () => {
    requestMock.mockResolvedValue(
      replyError(422, {
        detail: 'Request validation failed',
        errors: [{ loc: ['body', 'full_name'], msg: 'Full name must be between 2 and 100 characters.' }],
      }),
    );

    await expect(api.post('/api/v1/auth/register', {})).rejects.toMatchObject({
      status: 422,
      message: 'full_name: Full name must be between 2 and 100 characters.',
    });
  });

  it('refreshes once and retries an eligible request after a 401', async () => {
    requestMock
      .mockResolvedValueOnce(replyError(401, { detail: 'Expired' }))
      .mockResolvedValueOnce(replyOk({ ok: true }))
      .mockResolvedValueOnce(replyOk({ value: 42 }));

    const result = await api.get<{ value: number }>('/api/v1/profiles/me');

    expect(result.value).toBe(42);
    expect(requestMock).toHaveBeenCalledTimes(3);
    expect(requestMock.mock.calls[0][1]).toBe(`${API_BASE_URL}/api/v1/profiles/me`);
    expect(requestMock.mock.calls[1][0]).toBe('POST');
    expect(requestMock.mock.calls[1][1]).toBe(`${API_BASE_URL}/api/v1/auth/refresh`);
    expect(requestMock.mock.calls[2][1]).toBe(`${API_BASE_URL}/api/v1/profiles/me`);
  });

  it('does not loop when refresh fails', async () => {
    requestMock
      .mockResolvedValueOnce(replyError(401, { detail: 'Expired' }))
      .mockResolvedValueOnce(replyError(401, { detail: 'No session' }));

    await expect(api.get('/api/v1/profiles/me')).rejects.toMatchObject({
      status: 401,
      message: 'Session expired. Please sign in again.',
    });
    expect(requestMock).toHaveBeenCalledTimes(2);
  });

  it('signals session expiration when the refresh is rejected', async () => {
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    try {
      requestMock
        .mockResolvedValueOnce(replyError(401, { detail: 'Expired' }))
        .mockResolvedValueOnce(replyError(401, { detail: 'No session' }));

      await expect(api.get('/api/v1/profiles/me')).rejects.toMatchObject({
        status: 401,
        message: 'Session expired. Please sign in again.',
      });
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
    }
  });

  it('does not signal session expiration when refresh fails at the network layer', async () => {
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    try {
      requestMock
        .mockResolvedValueOnce(replyError(401, { detail: 'Expired' }))
        .mockRejectedValueOnce(new Error('offline'));

      await expect(api.get('/api/v1/profiles/me')).rejects.toMatchObject({
        status: 0,
        message: 'Unable to reach the server. Please try again later.',
      });
      expect(listener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
    }
  });

  it('shares one CSRF bootstrap request across parallel calls', async () => {
    document.cookie = 'mtg_csrf_token=; max-age=0; path=/';
    requestMock.mockImplementation((_method, url) => {
      if (url.includes('/auth/csrf')) {
        return replyOk({ csrf_token: 'csrf-123' });
      }
      return replyOk({ ok: true });
    });

    await Promise.all([
      api.get('/api/v1/skills/summary'),
      api.get('/api/v1/assessments/attempts'),
      api.get('/api/v1/gap-analysis'),
    ]);

    const csrfCalls = requestMock.mock.calls.filter(([, url]) => String(url).includes('/auth/csrf'));
    expect(csrfCalls.length).toBe(1);
  });

  it('does not log a user out when refresh fails at the network layer', async () => {
    requestMock
      .mockResolvedValueOnce(replyError(401, { detail: 'Expired' }))
      .mockRejectedValueOnce(new Error('offline'));

    await expect(api.get('/api/v1/profiles/me')).rejects.toMatchObject({
      status: 0,
      message: 'Unable to reach the server. Please try again later.',
    });
    expect(requestMock).toHaveBeenCalledTimes(2);
  });

  it('reports an unavailable backend clearly', async () => {
    requestMock.mockRejectedValue(new Error('offline'));

    await expect(api.get('/api/v1/auth/me')).rejects.toMatchObject({
      status: 0,
      message: 'Unable to reach the server. Please try again later.',
    });
  });
});
