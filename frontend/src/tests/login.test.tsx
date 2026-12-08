import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthProvider';
import { Login } from '../pages/Login';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

const mePayload = { user: { id: 'u1', email: 'student@example.com', full_name: 'Student' } };

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<div>Dashboard page</div>} />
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

describe('Login page', () => {
  it('shows validation errors for invalid fields', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'Unauthorized' }, 401, false));
    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'not-an-email' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText('Enter a valid email address.')).toBeDefined();
    expect(screen.getByText('Password must be at least 8 characters.')).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/auth/login'),
      expect.anything(),
    );
  });

  it('navigates after a successful API login', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/auth/login')) return Promise.resolve(jsonResponse({ id: 'u1' }));
      if (url.includes('/auth/me')) return Promise.resolve(jsonResponse(mePayload));
      return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
    });

    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'student@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'password1' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText('Dashboard page')).toBeDefined();
  });

  it('displays an API error when credentials are rejected', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/auth/login')) {
        return Promise.resolve(jsonResponse({ detail: 'Invalid email or password' }, 401, false));
      }
      if (url.includes('/auth/refresh')) {
        return Promise.resolve(jsonResponse({ detail: 'No session' }, 401, false));
      }
      return Promise.resolve(jsonResponse({ detail: 'Unauthorized' }, 401, false));
    });

    renderLogin();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'student@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'password1' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText('Invalid email or password')).toBeDefined();
  });
});
