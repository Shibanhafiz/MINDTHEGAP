import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthProvider';
import { AdminRoute } from '../components/layout/ProtectedRoute';
import { AdminDashboard } from '../pages/admin/AdminDashboard';
import { AdminUsers } from '../pages/admin/AdminUsers';
import { AdminQuestions } from '../pages/admin/AdminQuestions';
import { AdminOpportunities } from '../pages/admin/AdminOpportunities';
import { AdminReports } from '../pages/admin/AdminReports';
import { Opportunities } from '../pages/Opportunities';
import { OpportunityDetail } from '../pages/OpportunityDetail';

const fetchMock = vi.fn();
function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

const stats = {
  total_users: 4,
  active_users: 3,
  disabled_users: 1,
  total_skills: 12,
  total_assessments_taken: 7,
  total_gap_analyses: 2,
  total_opportunities: 3,
  published_opportunities: 2,
  open_reports: 1,
};

const user = (id: string, email: string, isActive = true) => ({
  id,
  full_name: 'Test Person',
  email,
  role: 'user',
  is_active: isActive,
  created_at: '2026-01-01T10:00:00Z',
});

const question = {
  id: 'q-1',
  skill_id: 's-1',
  skill_name: 'Python',
  question_text: 'What does len() return?',
  difficulty: 'beginner',
  explanation: 'It returns the number of items.',
  is_active: true,
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
  options: [
    { id: 'o-1', option_text: 'Number of items', display_order: 1, is_correct: true },
    { id: 'o-2', option_text: 'Last index', display_order: 2, is_correct: false },
  ],
};

const catalogue = {
  categories: [{ id: 'c-1', name: 'Programming Languages' }],
  skills: [{ id: 's-1', name: 'Python', normalized_name: 'python', category_name: 'Programming Languages' }],
};

const opportunity = {
  id: 'o-1',
  title: 'Backend Intern',
  company: 'Example Labs',
  description: 'Demo listing. Not a real opening.',
  opportunity_type: 'internship',
  experience_level: 'entry',
  location: 'Remote',
  skills_required: ['Python', 'SQL'],
  preferred_skills: ['Docker'],
  application_url: 'https://example.com/apply',
  application_deadline: '2099-12-31T23:59:00Z',
  is_published: true,
  is_active: true,
  created_by: 'admin-1',
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
};

const report = {
  id: 'r-1',
  reporter_user_id: 'u-1',
  target_type: 'opportunity',
  target_id: 'o-1',
  reason: 'Broken application link',
  description: 'The application link returns a 404 page.',
  status: 'open',
  resolution_note: null,
  resolved_by: null,
  resolved_at: null,
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
};

function renderAdminRoute() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <AuthProvider>
        <Routes>
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <div>Admin-only content</div>
              </AdminRoute>
            }
          />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  document.cookie = 'mtg_csrf_token=test-csrf; path=/';
});

afterEach(() => vi.unstubAllGlobals());

describe('Phase 8 admin access', () => {
  it('denies authenticated non-admins', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ user: { id: 'u-1', email: 'u@example.test', role: 'user' } }));
    renderAdminRoute();
    expect(await screen.findByText('Access denied')).toBeDefined();
    expect(screen.queryByText('Admin-only content')).toBeNull();
  });

  it('allows authenticated admins', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ user: { id: 'a-1', email: 'a@example.test', role: 'admin' } }));
    renderAdminRoute();
    expect(await screen.findByText('Admin-only content')).toBeDefined();
  });

  it('redirects unauthenticated visitors away from admin routes', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'Unauthorized' }, 401, false));
    renderAdminRoute();
    expect(await screen.findByText('Login page')).toBeDefined();
    expect(screen.queryByText('Admin-only content')).toBeNull();
  });
});

describe('Phase 8 admin dashboard and users', () => {
  it('renders live statistics', async () => {
    fetchMock.mockResolvedValue(jsonResponse(stats));
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    expect(await screen.findByText('4')).toBeDefined();
    expect(screen.getByText('Total users')).toBeDefined();
    expect(screen.getByText('Open reports')).toBeDefined();
  });

  it('shows a clear error state when statistics cannot load', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'Server error' }, 500, false));
    render(<MemoryRouter><AdminDashboard /></MemoryRouter>);
    expect(await screen.findByText('Server error')).toBeDefined();
  });

  it('searches users and disable/reactivate updates the row', async () => {
    const disabled = user('u-2', 'disabled@example.test', false);
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [user('u-1', 'u@example.test'), disabled], total: 2, limit: 20, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse({ items: [disabled], total: 1, limit: 20, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse(user('u-2', 'disabled@example.test', true)));

    render(<AdminUsers />);
    expect(await screen.findByText('u@example.test')).toBeDefined();
    expect(screen.getByText('Disabled')).toBeDefined();

    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'disabled@' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('q=disabled%40'), expect.anything()));

    fireEvent.click(await screen.findByRole('button', { name: 'Reactivate' }));
    // Confirmation dialog: confirm the reactivation
    const reactivateButtons = await screen.findAllByRole('button', { name: 'Reactivate' });
    fireEvent.click(reactivateButtons[reactivateButtons.length - 1]);
    await waitFor(() => expect(screen.queryByText('Disabled')).toBeNull());
  });
});

describe('Phase 8 assessment question management', () => {
  it('validates question text before creating a question', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, limit: 100, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse(catalogue));

    render(<AdminQuestions />);
    await screen.findByRole('button', { name: 'Create question' });
    fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'abc' } });
    fireEvent.change(screen.getByLabelText('Explanation'), { target: { value: 'Number of items.' } });
    fireEvent.change(screen.getByPlaceholderText('Option 1'), { target: { value: 'Number of items' } });
    fireEvent.change(screen.getByPlaceholderText('Option 2'), { target: { value: 'Last index' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create question' }));
    expect(await screen.findByText('Question text must be at least 5 characters.')).toBeDefined();
    const createCalls = fetchMock.mock.calls.filter((call) => String(call[0]).includes('assessment-questions') && call[1]?.method === 'POST');
    expect(createCalls).toHaveLength(0);
  });

  it('creates a question with one correct option', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, limit: 100, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse(catalogue))
      .mockResolvedValueOnce(jsonResponse(question, 201));

    render(<AdminQuestions />);
    await screen.findByRole('button', { name: 'Create question' });
    fireEvent.change(screen.getByLabelText('Question'), { target: { value: question.question_text } });
    fireEvent.change(screen.getByLabelText('Explanation'), { target: { value: question.explanation } });
    fireEvent.change(screen.getByPlaceholderText('Option 1'), { target: { value: question.options[0].option_text } });
    fireEvent.change(screen.getByPlaceholderText('Option 2'), { target: { value: question.options[1].option_text } });
    fireEvent.click(screen.getByRole('button', { name: 'Create question' }));
    await waitFor(() => expect(screen.getByText(question.question_text)).toBeDefined());
  });
});

describe('Phase 8 opportunities', () => {
  it('browses, filters and opens an opportunity detail', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [opportunity], total: 1, limit: 20, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse({ items: [opportunity], total: 1, limit: 20, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse(opportunity));

    render(
      <MemoryRouter initialEntries={['/opportunities']}>
        <Routes>
          <Route path="/opportunities" element={<Opportunities />} />
          <Route path="/opportunities/:opportunityId" element={<OpportunityDetail />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Backend Intern')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /open search/i }));
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'Python' } });
    fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'Remote' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('q=Python'), expect.anything()));

    fireEvent.click(screen.getByRole('link', { name: 'View details' }));
    expect(await screen.findByRole('link', { name: 'Open application link' })).toBeDefined();
    expect(screen.getByText('Python, SQL')).toBeDefined();
  });

  it('shows a truncation notice when more opportunities exist than one page returns', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ items: [opportunity], total: 3, limit: 20, offset: 0 }),
    );

    render(
      <MemoryRouter initialEntries={['/opportunities']}>
        <Routes>
          <Route path="/opportunities" element={<Opportunities />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/Showing the first 1 of 3 opportunities/),
    ).toBeDefined();
  });

  it('creates and publishes an opportunity after validation', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, limit: 100, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse(opportunity, 201));

    render(<AdminOpportunities />);
    await screen.findByRole('button', { name: 'Create opportunity' });
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Backend Intern' } });
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Example Labs' } });
    fireEvent.change(screen.getByLabelText('Required skills (comma-separated)'), { target: { value: 'Python, SQL' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Published' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create opportunity' }));
    await waitFor(() => expect(screen.getByText('Backend Intern')).toBeDefined());
  });
});

describe('Phase 8 reports', () => {
  it('submits a report with validation and clear success', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(opportunity))
      .mockResolvedValueOnce(jsonResponse(report, 201));

    render(
      <MemoryRouter initialEntries={['/opportunities/o-1']}>
        <Routes><Route path="/opportunities/:opportunityId" element={<OpportunityDetail />} /></Routes>
      </MemoryRouter>,
    );
    await screen.findByText('Backend Intern');
    fireEvent.click(screen.getByRole('button', { name: 'Submit report' }));
    expect(await screen.findByText('Please provide details (at least 10 characters).')).toBeDefined();

    fireEvent.change(screen.getByLabelText('Details'), { target: { value: 'The application link returns a 404 page.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit report' }));
    expect(await screen.findByText('Report submitted. An administrator can review it.')).toBeDefined();
  });

  it('lets an admin resolve a report with a note', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [report], total: 1, limit: 20, offset: 0 }))
      .mockResolvedValueOnce(jsonResponse({ ...report, status: 'resolved', resolution_note: 'Link updated.' }));

    render(<AdminReports />);
    expect(await screen.findByText('The application link returns a 404 page.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Resolution note'), { target: { value: 'Link updated.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    await waitFor(() => expect(screen.getAllByText('Resolved').length).toBeGreaterThan(0));
  });
});
