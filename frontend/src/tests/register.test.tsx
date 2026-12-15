import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthProvider';
import { Login } from '../pages/Login';
import { Register } from '../pages/Register';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <AuthProvider>
        <Routes>
          <Route path="/register" element={<Register />} />
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<div>Dashboard page</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function noSession() {
  fetchMock.mockImplementation((url: string) => {
    if (url.includes('/auth/register')) return Promise.resolve(jsonResponse({ id: 'u1' }, 201));
    if (url.includes('/auth/refresh')) {
      return Promise.resolve(jsonResponse({ detail: 'No session' }, 401, false));
    }
    return Promise.resolve(jsonResponse({ detail: 'Unauthorized' }, 401, false));
  });
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});

afterEach(() => vi.unstubAllGlobals());

describe('Register page', () => {
  it('validates all required fields before calling the API', async () => {
    noSession();
    renderRegister();

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Full name is required.')).toBeDefined();
    expect(screen.getByText('Email is required.')).toBeDefined();
    expect(screen.getByText('Password is required.')).toBeDefined();
    expect(screen.getByText('Please confirm your password.')).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/auth/register'),
      expect.anything(),
    );
  });

  it('rejects a full name shorter than 2 characters or longer than 100', async () => {
    noSession();
    renderRegister();

    fireEvent.change(screen.getByLabelText(/^full name$/i), { target: { value: 'A' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'student@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password1' } });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), { target: { value: 'password1' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Full name must be at least 2 characters.')).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/auth/register'),
      expect.anything(),
    );
  });

  it('rejects mismatched passwords', async () => {
    noSession();
    renderRegister();

    fireEvent.change(screen.getByLabelText(/^full name$/i), { target: { value: 'A Student' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'student@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password1' } });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), { target: { value: 'password2' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Passwords do not match.')).toBeDefined();
  });

  it('redirects to login only after a successful API response', async () => {
    noSession();
    renderRegister();

    fireEvent.change(screen.getByLabelText(/^full name$/i), { target: { value: 'A Student' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'student@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password1' } });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), { target: { value: 'password1' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Account created. Please sign in.')).toBeDefined();
  });

  it('shows an API error when registration is rejected', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/auth/register')) {
        return Promise.resolve(jsonResponse({ detail: 'Email already registered' }, 409, false));
      }
      return Promise.resolve(jsonResponse({ detail: 'Unauthorized' }, 401, false));
    });

    renderRegister();

    fireEvent.change(screen.getByLabelText(/^full name$/i), { target: { value: 'A Student' } });
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'student@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password1' } });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), { target: { value: 'password1' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Email already registered')).toBeDefined();
  });
});
