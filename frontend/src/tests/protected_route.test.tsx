import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthProvider';
import { ProtectedRoute } from '../components/layout/ProtectedRoute';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

function LoginProbe() {
  const location = useLocation();
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
  return (
    <div>
      Login page
      <span data-testid="from">{from ?? ''}</span>
    </div>
  );
}

function renderProtected() {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <AuthProvider>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <div>Private dashboard</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});

afterEach(() => vi.unstubAllGlobals());

describe('ProtectedRoute', () => {
  it('shows a loading state while the session is checked', () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderProtected();
    expect(screen.getByText(/checking your session/i)).toBeDefined();
  });

  it('redirects unauthenticated users and preserves the intended destination', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/auth/refresh')) {
        return Promise.resolve(jsonResponse({ detail: 'No session' }, 401, false));
      }
      return Promise.resolve(jsonResponse({ detail: 'Unauthorized' }, 401, false));
    });
    renderProtected();

    expect(await screen.findByText(/login page/i)).toBeDefined();
    expect(screen.getByTestId('from').textContent).toBe('/dashboard');
    expect(screen.queryByText('Private dashboard')).toBeNull();
  });

  it('renders private content for an authenticated session', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ user: { id: 'u1', email: 'student@example.com' } }),
    );
    renderProtected();

    expect(await screen.findByText('Private dashboard')).toBeDefined();
  });

  it('shows an error state with retry instead of redirecting when the backend is down', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    renderProtected();

    expect(await screen.findByText('Unable to verify session')).toBeDefined();
    expect(screen.getByRole('button', { name: /try again/i })).toBeDefined();
    await waitFor(() => expect(screen.queryByText(/login page/i)).toBeNull());
  });
});
