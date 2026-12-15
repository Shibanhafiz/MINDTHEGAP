import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthProvider';
import { useAuth } from '../hooks/useAuth';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

const mePayload = { user: { id: 'u1', email: 'student@example.com', full_name: 'Student' } };

function Probe() {
  const { status, user, error, logout } = useAuth();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="email">{user?.email ?? ''}</span>
      <span data-testid="error">{error ?? ''}</span>
      <button onClick={() => void logout()}>Sign out</button>
    </div>
  );
}

function renderProbe() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});

afterEach(() => vi.unstubAllGlobals());

describe('AuthProvider initialization', () => {
  it('restores a session from GET /auth/me', async () => {
    fetchMock.mockResolvedValue(jsonResponse(mePayload));

    renderProbe();

    expect(await screen.findByText('student@example.com')).toBeDefined();
    expect(screen.getByTestId('status').textContent).toBe('authenticated');
  });

  it('becomes unauthenticated when the API returns 401', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/auth/refresh')) {
        return Promise.resolve(jsonResponse({ detail: 'No session' }, 401, false));
      }
      return Promise.resolve(jsonResponse({ detail: 'Unauthorized' }, 401, false));
    });

    renderProbe();

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('unauthenticated'));
  });

  it('reports an unavailable backend as an error state', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));

    renderProbe();

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('error'));
    expect(screen.getByTestId('error').textContent).toContain('Unable to reach the server');
  });

  it('treats login as successful when /me fails after a successful login', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/auth/login')) return Promise.resolve(jsonResponse({ ok: true }));
      if (url.includes('/auth/csrf')) return Promise.resolve(jsonResponse({ csrf_token: 'x' }));
      return Promise.resolve(jsonResponse({ detail: 'Server error' }, 500, false));
    });

    function LoginProbe() {
      const { login } = useAuth();
      const [result, setResult] = useState('');
      return (
        <div>
          <button
            onClick={async () => {
              const r = await login({ email: 'a@example.com', password: 'Password1' });
              setResult(r.ok ? 'ok' : 'failed');
            }}
          >
            go
          </button>
          <span data-testid="result">{result}</span>
        </div>
      );
    }

    render(
      <MemoryRouter>
        <AuthProvider><LoginProbe /></AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /go/i }));
    await waitFor(() => expect(screen.getByTestId('result').textContent).toBe('ok'));
  });

  it('logs out and returns to the unauthenticated state', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/auth/logout')) return Promise.resolve(jsonResponse({ message: 'Signed out.' }));
      return Promise.resolve(jsonResponse(mePayload));
    });

    renderProbe();
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('authenticated'));

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('unauthenticated'));
    expect(screen.getByTestId('email').textContent).toBe('');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/logout'),
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
