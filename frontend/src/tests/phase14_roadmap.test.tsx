import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Roadmap } from '../pages/Roadmap';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

function method(init?: RequestInit) {
  return (init?.method ?? 'GET').toUpperCase();
}

const analyses = [
  {
    id: 'g-1',
    job_description_id: 'jd-1',
    title: 'Junior Developer',
    company: 'Acme',
    created_at: '2026-01-01T10:00:00Z',
    required_skill_count: 2,
    preferred_skill_count: 1,
    matched_skill_count: 0,
    partial_skill_count: 1,
    missing_skill_count: 2,
  },
  {
    id: 'g-2',
    job_description_id: 'jd-2',
    title: 'Data Analyst',
    company: 'Beta',
    created_at: '2026-01-02T10:00:00Z',
    required_skill_count: 1,
    preferred_skill_count: 0,
    matched_skill_count: 1,
    partial_skill_count: 0,
    missing_skill_count: 0,
  },
];

const item1 = {
  id: 'item-1',
  roadmap_id: 'r-1',
  milestone: 'Required skills',
  title: 'Learn Python',
  description: 'No supporting evidence was found for Python.',
  type: 'learning',
  order_index: 1,
  is_completed: true,
  completed_at: '2026-01-02T10:00:00Z',
  skill_id: 'skill-python',
  skill_name: 'Python',
  requirement_type: 'required',
  priority: 'high',
  why_it_matters: 'Python is required for Junior Developer at Acme.',
  recommended_action: 'Build a small project using Python.',
};

const item2 = {
  id: 'item-2',
  roadmap_id: 'r-1',
  milestone: 'Required skills',
  title: 'Verify FastAPI with an assessment',
  description: 'FastAPI evidence is self-declared only.',
  type: 'verification',
  order_index: 2,
  is_completed: false,
  completed_at: null,
  skill_id: 'skill-fastapi',
  skill_name: 'FastAPI',
  requirement_type: 'required',
  priority: 'high',
  why_it_matters: 'FastAPI is required for Junior Developer at Acme.',
  recommended_action: 'Pass the FastAPI assessment to verify it.',
};

const item3 = {
  id: 'item-3',
  roadmap_id: 'r-1',
  milestone: 'Preferred skills',
  title: 'Learn Docker',
  description: 'No supporting evidence was found for Docker.',
  type: 'learning',
  order_index: 3,
  is_completed: false,
  completed_at: null,
  skill_id: 'skill-docker',
  skill_name: 'Docker',
  requirement_type: 'preferred',
  priority: 'medium',
  why_it_matters: 'Docker is preferred for Junior Developer at Acme.',
  recommended_action: 'Containerize a small app after required gaps.',
};

const detail = {
  id: 'r-1',
  gap_analysis_id: 'g-1',
  title: 'Roadmap: Junior Developer at Acme',
  description: 'Personalized plan generated deterministically from your gap analysis.',
  job_title: 'Junior Developer',
  company: 'Acme',
  created_at: '2026-01-01T11:00:00Z',
  updated_at: '2026-01-01T11:00:00Z',
  total_items: 3,
  completed_items: 1,
  progress_percentage: 33,
  items: [item1, item2, item3],
};

const { items: _items, ...summary } = detail;

const refreshedDetail = {
  ...detail,
  updated_at: '2026-01-03T10:00:00Z',
  total_items: 2,
  completed_items: 1,
  progress_percentage: 50,
  items: [
    { ...item2, order_index: 1 },
    { ...item1, milestone: 'Completed earlier', order_index: 2 },
  ],
};

function renderRoadmap() {
  return render(
    <MemoryRouter initialEntries={['/roadmap']}>
      <Roadmap />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  document.cookie = 'mtg_csrf_token=test-csrf; path=/';
});

afterEach(() => vi.unstubAllGlobals());

describe('Phase 14 learning roadmap', () => {
  it('loads ordered steps, toggles completion, and refreshes with latest evidence', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/gap-analysis')) return Promise.resolve(jsonResponse(analyses));
      if (url.endsWith('/roadmaps') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse({ items: [summary], total: 1 }));
      }
      if (url.endsWith('/roadmaps/r-1') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse(detail));
      }
      if (url.endsWith('/roadmap-items/item-2') && method(init) === 'PATCH') {
        return Promise.resolve(
          jsonResponse({
            ...item2,
            is_completed: true,
            completed_at: '2026-01-03T09:00:00Z',
          }),
        );
      }
      if (url.endsWith('/roadmaps/r-1/refresh') && method(init) === 'POST') {
        return Promise.resolve(jsonResponse(refreshedDetail));
      }
      return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
    });

    const { container } = renderRoadmap();

    expect(await screen.findByText('Roadmap: Junior Developer at Acme')).toBeDefined();
    expect(screen.getByText('1 of 3 steps complete · 33%')).toBeDefined();
    expect(screen.getByRole('progressbar', { name: 'Roadmap progress' }).getAttribute('aria-valuenow')).toBe('33');

    const headings = screen.getAllByRole('heading', { level: 4 }).map((node) => node.textContent);
    expect(headings).toEqual(['Learn Python', 'Verify FastAPI with an assessment', 'Learn Docker']);
    expect(screen.getAllByText('High priority')).toHaveLength(2);
    expect(screen.getByText('Medium priority')).toBeDefined();
    expect(screen.getByText('Required skills')).toBeDefined();
    expect(screen.getByText('Preferred skills')).toBeDefined();
    expect(screen.getByText('Python is required for Junior Developer at Acme.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Take the FastAPI assessment' }).getAttribute('href')).toBe(
      '/assessments/skill-fastapi',
    );
    expect(screen.getAllByRole('link', { name: /Add or update it in My Skills/ })[0].getAttribute('href')).toBe('/skills');
    // Only internal links are invented by the roadmap UI.
    expect(container.querySelectorAll('a[href^="http"]')).toHaveLength(0);

    // Toggle the second step complete.
    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(3);
    fireEvent.click(switches[1]);
    await waitFor(() =>
      expect(screen.getByRole('progressbar', { name: 'Roadmap progress' }).getAttribute('aria-valuenow')).toBe('67'),
    );
    expect(screen.getByText('2 of 3 steps complete · 67%')).toBeDefined();
    const patchCall = fetchMock.mock.calls.find((call) => call[1]?.method === 'PATCH');
    expect(String(patchCall?.[0])).toContain('/api/v1/roadmap-items/item-2');
    expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({ is_completed: true });

    // Refresh pulls updated steps and preserves completed history.
    fireEvent.click(screen.getByRole('button', { name: 'Refresh with latest evidence' }));
    expect(await screen.findByText('Roadmap refreshed with your latest evidence.')).toBeDefined();
    expect(screen.getByText('1 of 2 steps complete · 50%')).toBeDefined();
    const refreshedHeadings = screen.getAllByRole('heading', { level: 4 }).map((node) => node.textContent);
    expect(refreshedHeadings).toEqual([
      'Verify FastAPI with an assessment',
      'Learn Python',
    ]);
    expect(screen.getByText('Completed earlier')).toBeDefined();
  });

  it('generates a roadmap from the selected gap analysis', async () => {
    const created = {
      ...detail,
      id: 'r-2',
      gap_analysis_id: 'g-2',
      title: 'Roadmap: Data Analyst at Beta',
      job_title: 'Data Analyst',
      company: 'Beta',
      total_items: 1,
      completed_items: 0,
      progress_percentage: 0,
      items: [{ ...item3, id: 'item-new', roadmap_id: 'r-2', order_index: 1 }],
    };
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/gap-analysis')) return Promise.resolve(jsonResponse(analyses));
      if (url.endsWith('/roadmaps') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse({ items: [], total: 0 }));
      }
      if (url.endsWith('/roadmaps') && method(init) === 'POST') {
        return Promise.resolve(jsonResponse(created, 201));
      }
      return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
    });

    renderRoadmap();
    expect(await screen.findByText('No roadmap yet')).toBeDefined();

    fireEvent.change(screen.getByLabelText('Gap analysis'), { target: { value: 'g-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate roadmap' }));

    expect(await screen.findByText('Roadmap: Data Analyst at Beta')).toBeDefined();
    expect(screen.getByText(/Roadmap ready/)).toBeDefined();
    const postCall = fetchMock.mock.calls.find((call) => call[1]?.method === 'POST');
    expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({ gap_analysis_id: 'g-2' });
    expect(screen.getByText('Learn Docker')).toBeDefined();
  });

  it('shows an honest empty state when there are no gap analyses', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/gap-analysis')) return Promise.resolve(jsonResponse([]));
      if (url.endsWith('/roadmaps') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse({ items: [], total: 0 }));
      }
      return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
    });

    renderRoadmap();
    expect(await screen.findByText('No roadmap yet')).toBeDefined();
    expect(screen.getByText(/No gap analyses yet/)).toBeDefined();
    expect(screen.queryByText(/coming soon/i)).toBeNull();
    const links = screen.getAllByRole('link', { name: 'Go to career gap analysis' });
    expect(links.length).toBeGreaterThan(0);
    links.forEach((link) => expect(link.getAttribute('href')).toBe('/career'));
  });

  it('shows a load error with retry', async () => {
    let failFirst = true;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/gap-analysis')) {
        if (failFirst) {
          failFirst = false;
          return Promise.resolve(jsonResponse({ detail: 'Server error' }, 500, false));
        }
        return Promise.resolve(jsonResponse(analyses));
      }
      if (url.endsWith('/roadmaps') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse({ items: [], total: 0 }));
      }
      return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
    });

    renderRoadmap();
    expect(await screen.findByText('Server error')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No roadmap yet')).toBeDefined();
  });
});
