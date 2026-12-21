import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthProvider';
import { useAuth } from '../hooks/useAuth';
import { ApiError, SESSION_EXPIRED_EVENT } from '../lib/api';

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return { ...actual, api: apiMock };
});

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
  apiMock.get.mockReset();
  apiMock.post.mockReset();
  apiMock.patch.mockReset();
  apiMock.put.mockReset();
  apiMock.delete.mockReset();
});

describe('AuthProvider initialization', () => {
  it('restores a session from GET /auth/me', async () => {
    apiMock.get.mockResolvedValue(mePayload);

    renderProbe();

    expect(await screen.findByText('student@example.com')).toBeDefined();
    expect(screen.getByTestId('status').textContent).toBe('authenticated');
    expect(apiMock.get).toHaveBeenCalledWith('/api/v1/auth/me');
  });

  it('becomes unauthenticated when the API returns 401', async () => {
    apiMock.get.mockRejectedValue(new ApiError('Session expired. Please sign in again.', 401));

    renderProbe();

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('unauthenticated'));
    expect(apiMock.get).toHaveBeenCalledWith('/api/v1/auth/me');
  });

  it('becomes unauthenticated when the API client reports an expired session', async () => {
    apiMock.get.mockResolvedValue(mePayload);

    renderProbe();
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('authenticated'));

    act(() => {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    });

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('unauthenticated'));
    expect(screen.getByTestId('email').textContent).toBe('');
  });

  it('reports an unavailable backend as an error state', async () => {
    apiMock.get.mockRejectedValue(new ApiError('Unable to reach the server. Please try again later.', 0));

    renderProbe();

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('error'));
    expect(screen.getByTestId('error').textContent).toContain('Unable to reach the server');
  });

  it('treats login as successful when /me fails after a successful login', async () => {
    apiMock.get.mockRejectedValue(new ApiError('Server error', 500));
    apiMock.post.mockResolvedValue({ ok: true });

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
    expect(apiMock.post).toHaveBeenCalledWith('/api/v1/auth/login', {
      email: 'a@example.com',
      password: 'Password1',
    });
    expect(apiMock.get).toHaveBeenCalledWith('/api/v1/auth/me');
  });

  it('logs out and returns to the unauthenticated state', async () => {
    apiMock.get.mockResolvedValue(mePayload);
    apiMock.post.mockResolvedValue({ message: 'Signed out.' });

    renderProbe();
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('authenticated'));

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('unauthenticated'));
    expect(screen.getByTestId('email').textContent).toBe('');
    expect(apiMock.post).toHaveBeenCalledWith('/api/v1/auth/logout');
  });
});
