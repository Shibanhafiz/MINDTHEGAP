import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dashboard } from '../pages/Dashboard';
import type { AttemptHistoryItem } from '../types/assessments';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1', full_name: 'Tester', email: 't@example.com' } }),
}));

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) } as Response;
}

function attempt(i: number, status: 'submitted' | 'in_progress' = 'submitted'): AttemptHistoryItem {
  return {
    id: `a${i}`,
    skill_id: `s${i % 3}`,
    skill_name: 'Python',
    difficulty: 'beginner',
    status,
    total_questions: 4,
    correct_answers: 4,
    started_at: '2026-01-01T00:00:00Z',
  };
}

const summary = { total: 3, beginner: 3, intermediate: 0, advanced: 0, by_category: {} };

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe('Dashboard assessment retrieval', () => {
  it('reuses the already-fetched first page instead of fetching it again', async () => {
    const firstPage = Array.from({ length: 50 }, (_, i) => attempt(i));
    const secondPage = Array.from({ length: 10 }, (_, i) => attempt(50 + i));
    let attemptCalls: string[] = [];

    fetchMock.mockImplementation((url: string) => {
      const u = String(url);
      if (u.includes('/api/v1/assessments/attempts')) {
        attemptCalls.push(u);
        if (u.includes('offset=50')) return Promise.resolve(jsonResponse({ items: secondPage, total: 60, limit: 50, offset: 50 }));
        return Promise.resolve(jsonResponse({ items: firstPage, total: 60, limit: 50, offset: 0 }));
      }
      if (u.includes('/api/v1/skills/summary')) return Promise.resolve(jsonResponse(summary));
      if (u.includes('/api/v1/gap-analysis')) return Promise.resolve(jsonResponse([]));
      if (u.includes('/api/v1/github/repositories')) return Promise.resolve(jsonResponse([]));
      return Promise.resolve(jsonResponse({}));
    });

    render(<MemoryRouter><Dashboard /></MemoryRouter>);

    await waitFor(() => expect(screen.getByText(/Welcome back/i)).toBeDefined());
    await waitFor(() => expect(attemptCalls.some((u) => u.includes('offset=50'))).toBe(true));

    const page1Calls = attemptCalls.filter((u) => u.endsWith('/api/v1/assessments/attempts?limit=50'));
    expect(page1Calls.length).toBe(1);
    const offsetCalls = attemptCalls.filter((u) => u.includes('offset='));
    expect(offsetCalls.every((u) => !u.includes('offset=0'))).toBe(true);
    expect(attemptCalls.some((u) => u.includes('offset=50'))).toBe(true);
  });

  it('does not re-request other pages when everything is on the first page', async () => {
    let attemptCalls = 0;
    fetchMock.mockImplementation((url: string) => {
      const u = String(url);
      if (u.includes('/api/v1/assessments/attempts')) {
        attemptCalls++;
        return Promise.resolve(jsonResponse({ items: [attempt(0), attempt(1, 'in_progress')], total: 2, limit: 50, offset: 0 }));
      }
      if (u.includes('/api/v1/skills/summary')) return Promise.resolve(jsonResponse(summary));
      if (u.includes('/api/v1/gap-analysis')) return Promise.resolve(jsonResponse([]));
      if (u.includes('/api/v1/github/repositories')) return Promise.resolve(jsonResponse([]));
      return Promise.resolve(jsonResponse({}));
    });

    render(<MemoryRouter><Dashboard /></MemoryRouter>);

    await waitFor(() => expect(screen.getByText(/Welcome back/i)).toBeDefined());
    await new Promise((r) => setTimeout(r, 50));
    expect(attemptCalls).toBe(1);
  });
});
