import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL, ApiError, api } from '../lib/api';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  document.cookie = 'mtg_csrf_token=csrf-123; path=/';
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = 'mtg_csrf_token=; max-age=0; path=/';
});

describe('API client', () => {
  it('uses the centralized base URL and includes cookies on GET', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 'u1' }));

    const result = await api.get<{ id: string }>('/api/v1/auth/me');

    expect(result.id).toBe('u1');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE_URL}/api/v1/auth/me`);
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('include');
    expect((init.headers as Headers).get('X-CSRF-Token')).toBeNull();
  });

  it('sends JSON and the CSRF header on mutations', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));

    await api.post('/api/v1/auth/login', { email: 'a@example.com', password: 'secret1' });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Headers;
    expect(init.method).toBe('POST');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('X-CSRF-Token')).toBe('csrf-123');
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'a@example.com',
      password: 'secret1',
    });
  });

  it('throws ApiError with the server detail for non-2xx responses', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'Invalid credentials' }, 401, false));

    await expect(api.post('/api/v1/auth/login', {})).rejects.toMatchObject({
      status: 401,
      message: 'Invalid credentials',
    });
    await expect(api.get('/api/v1/auth/me')).rejects.toBeInstanceOf(ApiError);
  });

  it('surfaces a structured validation message instead of the generic 422 detail', async () => {
    fetchMock.mockResolvedValue(jsonResponse({
      detail: 'Request validation failed',
      errors: [{ loc: ['body', 'full_name'], msg: 'Full name must be between 2 and 100 characters.' }],
    }, 422, false));

    await expect(api.post('/api/v1/auth/register', {})).rejects.toMatchObject({
      status: 422,
      message: 'full_name: Full name must be between 2 and 100 characters.',
    });
  });

  it('refreshes once and retries an eligible request after a 401', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ detail: 'Expired' }, 401, false))
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(jsonResponse({ value: 42 }));

    const result = await api.get<{ value: number }>('/api/v1/profiles/me');

    expect(result.value).toBe(42);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toBe(`${API_BASE_URL}/api/v1/auth/refresh`);
  });

  it('does not loop when refresh fails', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ detail: 'Expired' }, 401, false))
      .mockResolvedValueOnce(jsonResponse({ detail: 'No session' }, 401, false));

    await expect(api.get('/api/v1/profiles/me')).rejects.toMatchObject({
      status: 401,
      message: 'Session expired. Please sign in again.',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('shares one CSRF bootstrap request across parallel calls', async () => {
    document.cookie = 'mtg_csrf_token=; max-age=0; path=/';
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/auth/csrf')) {
        return Promise.resolve(jsonResponse({ csrf_token: 'csrf-123' }));
      }
      return Promise.resolve(jsonResponse({ ok: true }));
    });

    await Promise.all([
      api.get('/api/v1/skills/summary'),
      api.get('/api/v1/assessments/attempts'),
      api.get('/api/v1/gap-analysis'),
    ]);

    const csrfCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes('/auth/csrf'));
    expect(csrfCalls.length).toBe(1);
  });

  it('does not log a user out when refresh fails at the network layer', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ detail: 'Expired' }, 401, false))
      .mockRejectedValueOnce(new Error('offline'));

    await expect(api.get('/api/v1/profiles/me')).rejects.toMatchObject({
      status: 0,
      message: 'Unable to reach the server. Please try again later.',
    });
  });

  it('reports an unavailable backend clearly', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));

    await expect(api.get('/api/v1/auth/me')).rejects.toMatchObject({
      status: 0,
      message: 'Unable to reach the server. Please try again later.',
    });
  });
});
