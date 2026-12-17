import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Opportunities } from '../pages/Opportunities';
import { OpportunityDetail } from '../pages/OpportunityDetail';
import { AdminOpportunities } from '../pages/admin/AdminOpportunities';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

const relevance = {
  level: 'moderate',
  match_score: 50,
  matched_required: [
    { skill_name: 'Python', evidence: ['assessment_verified'] },
    { skill_name: 'FastAPI', evidence: ['declared'] },
  ],
  missing_required: ['SQL'],
  matched_preferred: [{ skill_name: 'Docker', evidence: ['github_detected'] }],
  missing_preferred: ['React'],
  summary:
    'Matches 2 of 3 required skills (1 assessment-verified, 1 self-declared only, 0 GitHub-detected only).',
};

const opportunity = {
  id: 'opp-1',
  title: 'Backend Hackathon',
  company: 'Example Student Association',
  description: 'Demo listing. Not a real opening.',
  opportunity_type: 'hackathon',
  experience_level: 'entry',
  work_mode: 'remote',
  eligibility: 'Students and early-career learners',
  location: 'Online',
  skills_required: ['Python', 'FastAPI', 'SQL'],
  preferred_skills: ['Docker', 'React'],
  application_url: 'https://example.com/apply',
  application_deadline: '2099-12-31T23:59:00Z',
  is_published: true,
  is_active: true,
  created_by: 'admin-1',
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
  relevance,
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  document.cookie = 'mtg_csrf_token=test-csrf; path=/';
});

afterEach(() => vi.unstubAllGlobals());

describe('Phase 14 opportunities', () => {
  it('shows relevance with distinct evidence labels and extended filters', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [opportunity], total: 1, limit: 20, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse({ items: [opportunity], total: 1, limit: 20, offset: 0 }));

    render(
      <MemoryRouter initialEntries={['/opportunities']}>
        <Routes>
          <Route path="/opportunities" element={<Opportunities />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Backend Hackathon')).toBeDefined();
    expect(screen.getAllByText('Hackathon').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Remote').length).toBeGreaterThan(0);
    expect(screen.getByText('Moderate match')).toBeDefined();
    expect(screen.getByText('50% required-skill match')).toBeDefined();
    expect(screen.getByText(relevance.summary)).toBeDefined();
    const matchedList = screen.getByRole('list', { name: 'Matched required skills' });
    expect(within(matchedList).getByText('Python').closest('li')?.textContent).toContain('Assessment-verified');
    expect(within(matchedList).getByText('FastAPI').closest('li')?.textContent).toContain('Self-declared');

    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'training' } });
    fireEvent.change(screen.getByLabelText('Work mode'), { target: { value: 'hybrid' } });
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'relevance' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find((c) => String(c[0]).includes('work_mode=hybrid'));
      expect(call).toBeDefined();
      const url = String(call?.[0]);
      expect(url).toContain('opportunity_type=training');
      expect(url).toContain('sort=relevance');
    });
  });

  it('shows an honest empty state when nothing is published and does not invent listings', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ items: [], total: 0, limit: 20, offset: 0 }));

    render(
      <MemoryRouter initialEntries={['/opportunities']}>
        <Routes>
          <Route path="/opportunities" element={<Opportunities />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('No published opportunities yet')).toBeDefined();
    expect(screen.getByText(/Nothing is auto-generated or seeded/)).toBeDefined();
    expect(screen.queryByRole('link', { name: 'View details' })).toBeNull();
  });

  it('distinguishes no filter matches from an empty catalogue and offers to clear filters', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [opportunity], total: 1, limit: 20, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, limit: 20, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse({ items: [opportunity], total: 1, limit: 20, offset: 0 }));

    render(
      <MemoryRouter initialEntries={['/opportunities']}>
        <Routes>
          <Route path="/opportunities" element={<Opportunities />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText('Backend Hackathon');
    fireEvent.click(screen.getByRole('button', { name: /open search/i }));
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'quantum' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(await screen.findByText('No opportunities match your filters')).toBeDefined();
    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
    fireEvent.click(clearButtons[0]);
    expect(await screen.findByText('Backend Hackathon')).toBeDefined();
  });

  it('shows a detailed fit breakdown with work mode and eligibility on the detail page', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(opportunity));

    render(
      <MemoryRouter initialEntries={['/opportunities/opp-1']}>
        <Routes>
          <Route path="/opportunities/:opportunityId" element={<OpportunityDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Your fit for this opportunity')).toBeDefined();
    expect(screen.getByText('Moderate match')).toBeDefined();
    expect(screen.getByText(relevance.summary)).toBeDefined();
    const matched = screen.getAllByText(/·/);
    const texts = matched.map((node) => node.textContent);
    expect(texts).toContain('Python · Assessment-verified');
    expect(texts).toContain('FastAPI · Self-declared');
    expect(texts).toContain('Docker · GitHub-detected');
    expect(screen.getByText('Students and early-career learners')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Open your roadmap' }).getAttribute('href')).toBe('/roadmap');
    expect(screen.getByRole('link', { name: 'Review your skills' }).getAttribute('href')).toBe('/skills');
  });

  it('submits new opportunity fields from the admin form', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, limit: 100, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse({ ...opportunity, is_published: true }, 201));

    render(<AdminOpportunities />);
    await screen.findByRole('button', { name: 'Create opportunity' });
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Backend Hackathon' } });
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Example Student Association' } });
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'hackathon' } });
    fireEvent.change(screen.getByLabelText('Work mode'), { target: { value: 'remote' } });
    fireEvent.change(screen.getByLabelText('Eligibility'), { target: { value: 'Students and early-career learners' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Published' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create opportunity' }));

    await waitFor(() => expect(screen.getByText('Backend Hackathon')).toBeDefined());
    const call = fetchMock.mock.calls.find((c) => c[1]?.method === 'POST');
    const body = JSON.parse(String(call?.[1]?.body));
    expect(body.opportunity_type).toBe('hackathon');
    expect(body.work_mode).toBe('remote');
    expect(body.eligibility).toBe('Students and early-career learners');
  });
});
