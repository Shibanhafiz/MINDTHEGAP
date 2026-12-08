import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthProvider';
import { Profile } from '../pages/Profile';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

const profile = {
  id: 'u1',
  role: 'student',
  full_name: 'A Student',
  email: 'student@example.com',
  institution: 'VTU',
  department: 'CSE',
  education_level: 'B.Tech',
  current_academic_year: '3rd semester',
  graduation_year: 2027,
  bio: null,
  location: 'Bengaluru',
  career_interests: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function mockSession() {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (url.includes('/auth/me')) {
      return Promise.resolve(
        jsonResponse({
          user: { id: 'u1', email: 'student@example.com', full_name: 'A Student' },
        }),
      );
    }
    if (url.includes('/profiles/me') && init?.method === 'PATCH') {
      return Promise.resolve(jsonResponse({ ...profile, bio: 'Building skills.' }));
    }
    if (url.includes('/profiles/me')) return Promise.resolve(jsonResponse(profile));
    return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
  });
}

function renderProfile() {
  return render(
    <AuthProvider>
      <Profile />
    </AuthProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});

afterEach(() => vi.unstubAllGlobals());

describe('Profile page', () => {
  it('loads and displays the authenticated profile', async () => {
    mockSession();
    renderProfile();

    expect((await screen.findByLabelText(/college \/ institution/i) as HTMLInputElement).value).toBe('VTU');
    expect((screen.getByLabelText(/degree \/ program/i) as HTMLInputElement).value).toBe('B.Tech');
    expect(screen.getByText('student@example.com')).toBeDefined();
  });

  it('saves changes and shows success feedback', async () => {
    mockSession();
    renderProfile();

    const bio = await screen.findByLabelText(/short professional introduction/i);
    fireEvent.change(bio, { target: { value: 'Building skills.' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByText('Profile saved.')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/profiles/me'),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });

  it('shows a validation error for an invalid graduation year', async () => {
    mockSession();
    renderProfile();

    const year = await screen.findByLabelText(/graduation year/i);
    fireEvent.change(year, { target: { value: '18' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByText('Graduation year must be a four-digit number.')).toBeDefined();
  });

  it('shows an API error when saving fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/auth/me')) {
        return Promise.resolve(
          jsonResponse({ user: { id: 'u1', email: 'student@example.com' } }),
        );
      }
      if (url.includes('/profiles/me') && init?.method === 'PATCH') {
        return Promise.resolve(jsonResponse({ detail: 'Save failed' }, 400, false));
      }
      return Promise.resolve(jsonResponse(profile));
    });

    renderProfile();
    await screen.findByLabelText(/college \/ institution/i);
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByText('Save failed')).toBeDefined();
  });
});
