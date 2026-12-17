import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Skills } from '../pages/Skills';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

const catalogue = {
  categories: [
    { id: 'cat-1', name: 'Programming Languages' },
    { id: 'cat-2', name: 'Web Development' },
  ],
  skills: [
    { id: 's1', name: 'Python', normalized_name: 'python', category_name: 'Programming Languages' },
    { id: 's2', name: 'Java', normalized_name: 'java', category_name: 'Programming Languages' },
    { id: 's3', name: 'React', normalized_name: 'react', category_name: 'Web Development' },
  ],
};

function makeSkill(id: string, name: string, proficiency = 'beginner', category = 'Programming Languages') {
  return {
    id,
    skill_id: id === 'u1' ? 's1' : id === 'u2' ? 's2' : 's3',
    skill_name: name,
    category_name: category,
    proficiency_level: proficiency,
    acquisition_source: 'self_learning',
    years_of_experience: 2,
    evidence_url: null,
    notes: 'Practice note',
    evidence_type: null as string | null,
    source: null as string | null,
    confidence: null as number | null,
    verified: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

function renderSkills() {
  return render(
    <MemoryRouter>
      <Skills />
    </MemoryRouter>,
  );
}

function setupMock(
  initial: ReturnType<typeof makeSkill>[] = [],
  assessments: unknown[] = [],
) {
  let records = [...initial];
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (url.includes('/assessments/attempts')) {
      return Promise.resolve(
        jsonResponse({
          items: assessments,
          total: assessments.length,
          limit: 50,
          offset: 0,
        }),
      );
    }
    if (url.includes('/skills/catalogue')) return Promise.resolve(jsonResponse(catalogue));
    if (url.includes('/skills/summary')) {
      return Promise.resolve(
        jsonResponse({
          total: records.length,
          beginner: records.filter((r) => r.proficiency_level === 'beginner').length,
          intermediate: records.filter((r) => r.proficiency_level === 'intermediate').length,
          advanced: records.filter((r) => r.proficiency_level === 'advanced').length,
          by_category: records.reduce<Record<string, number>>((acc, r) => {
            acc[r.category_name] = (acc[r.category_name] ?? 0) + 1;
            return acc;
          }, {}),
        }),
      );
    }
    if (url.includes('/api/v1/skills') && (!init?.method || init.method === 'GET')) {
      const params = new URL(url, 'http://localhost').searchParams;
      let rows = records;
      if (params.get('search')) rows = rows.filter((r) => r.skill_name.toLowerCase().includes(params.get('search')!.toLowerCase()));
      if (params.get('category')) rows = rows.filter((r) => r.category_name === params.get('category'));
      if (params.get('proficiency')) rows = rows.filter((r) => r.proficiency_level === params.get('proficiency'));
      return Promise.resolve(jsonResponse(rows));
    }
    if (url.includes('/api/v1/skills') && init?.method === 'POST') {
      const body = JSON.parse(init.body as string);
      const skill = catalogue.skills.find((s) => s.id === body.skill_id)!;
      const record = makeSkill(`u${records.length + 1}`, skill.name, body.proficiency_level, skill.category_name);
      records = [...records, record];
      return Promise.resolve(jsonResponse(record, 201));
    }
    if (init?.method === 'PATCH') {
      const body = JSON.parse(init.body as string);
      const id = url.split('/').pop();
      records = records.map((r) => (r.id === id ? { ...r, ...body } : r));
      return Promise.resolve(jsonResponse(records.find((r) => r.id === id)));
    }
    if (init?.method === 'DELETE') {
      const id = url.split('/').pop();
      records = records.filter((r) => r.id !== id);
      return Promise.resolve(jsonResponse(null, 204));
    }
    return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
  });
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  document.cookie = 'mtg_csrf_token=test-csrf; path=/';
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = 'mtg_csrf_token=; max-age=0; path=/';
});

describe('Skills page', () => {
  it('loads the catalogue, summary and skill list', async () => {
    setupMock([makeSkill('u1', 'Python')]);
    renderSkills();

    expect(await screen.findByText('Python')).toBeDefined();
    expect(screen.getByText('Total skills')).toBeDefined();
    expect(screen.getByText('Programming Languages: 1')).toBeDefined();
  });

  it('shows an empty state when no skills exist', async () => {
    setupMock([]);
    renderSkills();

    expect(await screen.findByText('No skills yet')).toBeDefined();
  });

  it('shows verified badge and assessment evidence for assessment-verified skills', async () => {
    setupMock([
      {
        ...makeSkill('u1', 'Python', 'intermediate'),
        evidence_type: 'assessment_verified',
        source: 'assessment:intermediate',
        confidence: 67,
        verified: true,
      },
    ]);
    render(
      <MemoryRouter>
        <Skills />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Python')).toBeDefined();
    expect(screen.getAllByText('Assessment-verified').length).toBeGreaterThan(0);
    expect(screen.getByText('Intermediate assessment · 67% score')).toBeDefined();
    expect(screen.queryByRole('link', { name: /verify with assessment|retake assessment/i })).toBeNull();
  });

  it('shows self-declared status and a verification link for unverified skills', async () => {
    setupMock([makeSkill('u1', 'Python')]);
    render(
      <MemoryRouter>
        <Skills />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Python')).toBeDefined();
    expect(screen.getAllByText('Self-declared').length).toBeGreaterThan(0);
    const verifyLink = screen.getByRole('link', { name: 'Verify with assessment' });
    expect(verifyLink.getAttribute('href')).toBe('/assessments/s1');
  });

  it('shows a failed latest assessment without marking the skill verified', async () => {
    setupMock(
      [makeSkill('u1', 'Python')],
      [
        {
          id: 'assessment-fail',
          skill_id: 's1',
          skill_name: 'Python',
          category_name: 'Programming Languages',
          difficulty: 'beginner',
          status: 'submitted',
          total_questions: 3,
          correct_answers: 1,
          score_percentage: 33.33,
          passed: false,
          started_at: '2026-01-01T10:00:00Z',
          submitted_at: '2026-01-01T10:02:00Z',
          time_taken_seconds: 120,
        },
      ],
    );
    render(
      <MemoryRouter>
        <Skills />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Latest assessment')).toBeDefined();
    expect(screen.getByText('33.33%')).toBeDefined();
    expect(screen.getByText(/beginner · 1\/3 correct · Not passed \(needs 60%\)/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Review result' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Retake assessment to verify' }).getAttribute('href')).toBe(
      '/assessments/s1',
    );
    expect(screen.queryByText('Assessment-verified')).toBeNull();
  });

  it('shows the latest submitted assessment on a skill card', async () => {
    setupMock(
      [makeSkill('u1', 'Python')],
      [
        {
          id: 'assessment-1',
          skill_id: 's1',
          skill_name: 'Python',
          category_name: 'Programming Languages',
          difficulty: 'intermediate',
          status: 'submitted',
          total_questions: 3,
          correct_answers: 2,
          score_percentage: 66.67,
          started_at: '2026-01-01T10:00:00Z',
          submitted_at: '2026-01-01T10:02:00Z',
          time_taken_seconds: 120,
        },
      ],
    );
    render(
      <MemoryRouter>
        <Skills />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Latest assessment')).toBeDefined();
    expect(screen.getByText('66.67%')).toBeDefined();
    expect(screen.getByText(/intermediate · 2\/3 correct/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Review result' })).toBeDefined();
  });

  it('adds a skill through the dialog', async () => {
    setupMock([]);
    renderSkills();
    await screen.findByText('No skills yet');

    fireEvent.click(screen.getAllByRole('button', { name: /add skill/i })[0]);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(screen.getByLabelText('Skill'), { target: { value: 's1' } });
    fireEvent.change(screen.getByLabelText('Proficiency level'), { target: { value: 'intermediate' } });
    fireEvent.click(dialog.querySelector('button[type="submit"]')!);

    expect(await screen.findByText('Skill added.')).toBeDefined();
    expect(screen.getByText('Python')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/skills'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('shows duplicate and validation errors', async () => {
    setupMock([makeSkill('u1', 'Python')]);
    renderSkills();
    await screen.findByText('Python');

    fireEvent.click(screen.getByRole('button', { name: /add skill/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(dialog.querySelector('button[type="submit"]')!);
    expect(await screen.findByText('Choose a skill from the catalogue.')).toBeDefined();

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/catalogue')) return Promise.resolve(jsonResponse(catalogue));
      if (url.includes('/summary')) return Promise.resolve(jsonResponse({ total: 1, beginner: 1, intermediate: 0, advanced: 0, by_category: {} }));
      if (url.includes('/api/v1/skills') && (!init?.method || init.method === 'GET')) return Promise.resolve(jsonResponse([makeSkill('u1', 'Python')]));
      if (init?.method === 'POST') return Promise.resolve(jsonResponse({ detail: 'You have already added this skill.' }, 409, false));
      return Promise.resolve(jsonResponse(null));
    });
    fireEvent.change(screen.getByLabelText('Skill'), { target: { value: 's1' } });
    fireEvent.click(screen.getByRole('dialog').querySelector('button[type="submit"]')!);
    expect(await screen.findByText('You have already added this skill.')).toBeDefined();
  });

  it('edits a skill with a partial update', async () => {
    setupMock([makeSkill('u1', 'Python')]);
    renderSkills();
    await screen.findByText('Python');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(screen.getByLabelText('Proficiency level'), { target: { value: 'advanced' } });
    fireEvent.click(dialog.querySelector('button[type="submit"]')!);

    expect(await screen.findByText('Skill updated.')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/skills/u1'),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });

  it('confirms before deleting a skill', async () => {
    setupMock([makeSkill('u1', 'Python')]);
    renderSkills();
    await screen.findByText('Python');

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('button', { name: 'Confirm delete' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByText('Skill removed.')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/skills/u1'),
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('searches and filters using the API', async () => {
    setupMock([makeSkill('u1', 'Python'), makeSkill('u2', 'Java', 'advanced'), makeSkill('u3', 'React', 'advanced', 'Web Development')]);
    renderSkills();
    await screen.findByText('Python');

    fireEvent.change(screen.getByLabelText('Search skills'), { target: { value: 'java' } });
    await waitFor(() => expect(screen.queryByText('Python')).toBeNull());
    expect(screen.getByText('Java')).toBeDefined();
    const searchCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('search=java'));
    expect(searchCall).toBeDefined();

    fireEvent.change(screen.getByLabelText('Search skills'), { target: { value: '' } });
    await screen.findByLabelText('Category');
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Web Development' } });
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          (c) => new URL(String(c[0]), 'http://localhost').searchParams.get('category') === 'Web Development',
        ),
      ).toBe(true),
    );

    fireEvent.change(screen.getByLabelText('Proficiency'), { target: { value: 'advanced' } });
    await waitFor(() => expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('proficiency=advanced'))).toBe(true));
  });

  it('shows an API failure with a retry action', async () => {
    setupMock([makeSkill('u1', 'Python')]);
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/catalogue')) return Promise.resolve(jsonResponse(catalogue));
      if (url.includes('/summary')) return Promise.resolve(jsonResponse({ total: 0, beginner: 0, intermediate: 0, advanced: 0, by_category: {} }));
      return Promise.resolve(jsonResponse({ detail: 'Server error' }, 500, false));
    });
    renderSkills();

    expect(await screen.findByText('Server error')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeDefined();
  });
});
