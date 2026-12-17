import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Assessments } from '../pages/Assessments';
import { AssessmentInstructions } from '../pages/AssessmentInstructions';
import { AssessmentAttemptPage } from '../pages/AssessmentAttempt';
import { AssessmentResultPage } from '../pages/AssessmentResult';
import { AssessmentHistory } from '../pages/AssessmentHistory';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

const catalogue = {
  questions_per_attempt: 3,
  pass_threshold: 60,
  skills: [
    {
      skill_id: 'skill-1',
      skill_name: 'Python',
      category_name: 'Programming Languages',
      difficulties: [
        { difficulty: 'beginner', question_count: 3, available: true },
        { difficulty: 'intermediate', question_count: 1, available: false },
        { difficulty: 'advanced', question_count: 3, available: true },
      ],
    },
    {
      skill_id: 'skill-2',
      skill_name: 'PostgreSQL',
      category_name: 'Databases',
      difficulties: [
        { difficulty: 'beginner', question_count: 3, available: true },
        { difficulty: 'intermediate', question_count: 3, available: true },
        { difficulty: 'advanced', question_count: 3, available: true },
      ],
    },
  ],
};

const detail = {
  skill_id: 'skill-1',
  skill_name: 'Python',
  category_name: 'Programming Languages',
  description: 'Core Python language knowledge.',
  questions_per_attempt: 3,
  pass_threshold: 60,
  difficulties: catalogue.skills[0].difficulties,
};

const attempt = {
  id: 'attempt-1',
  skill_id: 'skill-1',
  skill_name: 'Python',
  category_name: 'Programming Languages',
  difficulty: 'beginner',
  status: 'in_progress',
  total_questions: 2,
  correct_answers: 0,
  score_percentage: null,
  started_at: '2026-01-01T10:00:00Z',
  submitted_at: null,
  time_taken_seconds: null,
  answered_count: 0,
  questions: [
    {
      id: 'q1',
      question_text: 'Which keyword defines a function?',
      display_order: 1,
      selected_option_id: null,
      options: [
        { id: 'o1', option_text: 'def', display_order: 1 },
        { id: 'o2', option_text: 'func', display_order: 2 },
        { id: 'o3', option_text: 'lambda', display_order: 3 },
        { id: 'o4', option_text: 'define', display_order: 4 },
      ],
    },
    {
      id: 'q2',
      question_text: 'What does 2 + 2 equal?',
      display_order: 2,
      selected_option_id: null,
      options: [
        { id: 'o5', option_text: '3', display_order: 1 },
        { id: 'o6', option_text: '4', display_order: 2 },
        { id: 'o7', option_text: '5', display_order: 3 },
        { id: 'o8', option_text: '22', display_order: 4 },
      ],
    },
  ],
};

const result = {
  id: 'attempt-1',
  skill_id: 'skill-1',
  skill_name: 'Python',
  category_name: 'Programming Languages',
  difficulty: 'beginner',
  status: 'submitted',
  total_questions: 2,
  correct_answers: 1,
  score_percentage: 50,
  started_at: '2026-01-01T10:00:00Z',
  submitted_at: '2026-01-01T10:01:05Z',
  time_taken_seconds: 65,
  questions: [
    {
      id: 'q1',
      question_text: 'Which keyword defines a function?',
      explanation: '`def` starts a function definition.',
      display_order: 1,
      selected_option_id: 'o1',
      correct_option_id: 'o1',
      is_correct: true,
      options: [
        { id: 'o1', option_text: 'def', display_order: 1, is_selected: true, is_correct: true },
        { id: 'o2', option_text: 'func', display_order: 2, is_selected: false, is_correct: false },
        { id: 'o3', option_text: 'lambda', display_order: 3, is_selected: false, is_correct: false },
        { id: 'o4', option_text: 'define', display_order: 4, is_selected: false, is_correct: false },
      ],
    },
    {
      id: 'q2',
      question_text: 'What does 2 + 2 equal?',
      explanation: 'Basic arithmetic gives four.',
      display_order: 2,
      selected_option_id: 'o7',
      correct_option_id: 'o6',
      is_correct: false,
      options: [
        { id: 'o5', option_text: '3', display_order: 1, is_selected: false, is_correct: false },
        { id: 'o6', option_text: '4', display_order: 2, is_selected: false, is_correct: true },
        { id: 'o7', option_text: '5', display_order: 3, is_selected: true, is_correct: false },
        { id: 'o8', option_text: '22', display_order: 4, is_selected: false, is_correct: false },
      ],
    },
  ],
};

function historyPage(offset: number) {
  const total = 12;
  const start = offset;
  const items = Array.from({ length: Math.min(10, total - start) }, (_, index) => {
    const number = start + index + 1;
    const submitted = number !== 10;
    return {
      id: `attempt-${number}`,
      skill_id: `skill-${number}`,
      skill_name: `Skill ${number}`,
      category_name: 'Programming Languages',
      difficulty: 'beginner',
      status: submitted ? 'submitted' : 'in_progress',
      total_questions: 3,
      correct_answers: submitted ? 2 : 0,
      score_percentage: submitted ? 66.67 : null,
      started_at: `2026-01-${String(number).padStart(2, '0')}T10:00:00Z`,
      submitted_at: submitted
        ? `2026-01-${String(number).padStart(2, '0')}T10:02:00Z`
        : null,
      time_taken_seconds: submitted ? 120 : null,
    };
  });
  return { items, total, limit: 10, offset };
}

function method(init?: RequestInit) {
  return (init?.method ?? 'GET').toUpperCase();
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

describe('Assessment catalogue', () => {
  it('lists skills with difficulty availability', async () => {
    fetchMock.mockResolvedValue(jsonResponse(catalogue));
    render(
      <MemoryRouter>
        <Assessments />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Python')).toBeDefined();
    expect(screen.getByText('PostgreSQL')).toBeDefined();
    expect(screen.getAllByText('Available')).toHaveLength(5);
    expect(
      screen.getByText('1 question available'),
    ).toBeDefined();
    expect(screen.getByText(/a score of 60% or more passes/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Attempt history' })).toBeDefined();
  });

  it('shows an empty state when no assessment skills exist', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ questions_per_attempt: 3, skills: [] }),
    );
    render(
      <MemoryRouter>
        <Assessments />
      </MemoryRouter>,
    );

    expect(await screen.findByText('No assessments available yet')).toBeDefined();
  });

  it('shows a load error and retries', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ detail: 'Server error' }, 500, false))
      .mockResolvedValueOnce(jsonResponse(catalogue));

    render(
      <MemoryRouter>
        <Assessments />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Server error')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Python')).toBeDefined();
  });
});

describe('Assessment instructions', () => {
  it('starts an available difficulty and navigates to the attempt', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/assessments/skill-1') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse(detail));
      }
      if (url.endsWith('/assessments/skill-1/start') && method(init) === 'POST') {
        return Promise.resolve(jsonResponse(attempt, 201));
      }
      if (url.includes('/assessments/attempts/attempt-1') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse(attempt));
      }
      return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
    });

    render(
      <MemoryRouter initialEntries={['/assessments/skill-1']}>
        <Routes>
          <Route
            path="/assessments/:skillId"
            element={<AssessmentInstructions />}
          />
          <Route
            path="/assessments/attempts/:attemptId"
            element={<AssessmentAttemptPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Core Python language knowledge.')).toBeDefined();
    expect(screen.getByText(/Score at least 60% to pass/)).toBeDefined();
    const startButtons = screen.getAllByRole('button', { name: 'Start' });
    expect(startButtons).toHaveLength(3);
    fireEvent.click(startButtons[0]);

    expect(await screen.findByText('Which keyword defines a function?')).toBeDefined();
    const startCall = fetchMock.mock.calls.find(
      (call) => String(call[0]).endsWith('/assessments/skill-1/start'),
    );
    expect(startCall).toBeDefined();
    const init = startCall?.[1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ difficulty: 'beginner' });
    expect((init.headers as Headers).get('X-CSRF-Token')).toBe('test-csrf');
  });

  it('disables difficulties without enough questions', async () => {
    fetchMock.mockResolvedValue(jsonResponse(detail));
    render(
      <MemoryRouter initialEntries={['/assessments/skill-1']}>
        <Routes>
          <Route
            path="/assessments/:skillId"
            element={<AssessmentInstructions />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Not enough questions yet')).toBeDefined();
    const startButtons = screen.getAllByRole('button', { name: 'Start' });
    expect((startButtons[1] as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Assessment attempt', () => {
  it('saves an answer and submits to the result page', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/attempt-1/answers') && method(init) === 'POST') {
        return Promise.resolve(
          jsonResponse({
            attempt_id: 'attempt-1',
            question_id: 'q1',
            selected_option_id: 'o1',
            answered_count: 1,
            total_questions: 2,
          }),
        );
      }
      if (url.endsWith('/attempt-1/submit') && method(init) === 'POST') {
        return Promise.resolve(
          jsonResponse({
            id: 'attempt-1',
            status: 'submitted',
            total_questions: 2,
            correct_answers: 1,
            score_percentage: 50,
            submitted_at: '2026-01-01T10:01:05Z',
            time_taken_seconds: 65,
          }),
        );
      }
      if (url.endsWith('/attempt-1/result') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse(result));
      }
      if (url.endsWith('/attempts/attempt-1') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse(attempt));
      }
      return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
    });

    render(
      <MemoryRouter initialEntries={['/assessments/attempts/attempt-1']}>
        <Routes>
          <Route
            path="/assessments/attempts/:attemptId"
            element={<AssessmentAttemptPage />}
          />
          <Route
            path="/assessments/attempts/:attemptId/result"
            element={<AssessmentResultPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('Which keyword defines a function?'),
    ).toBeDefined();
    expect(screen.getByText('0 of 2 answered')).toBeDefined();

    fireEvent.click(screen.getByLabelText('def'));
    expect(await screen.findByText('Saved')).toBeDefined();
    expect(screen.getByText('1 of 2 answered')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Submit assessment' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm submit' }));

    expect(await screen.findByText('50.00%')).toBeDefined();
    expect(screen.getByText('Solid progress')).toBeDefined();
    expect(screen.getByText('`def` starts a function definition.')).toBeDefined();
    expect(screen.getByText('Your answer — correct')).toBeDefined();
    expect(screen.getByText('Correct answer')).toBeDefined();
  });

  it('accepts an unanswered question with a warning', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/attempts/attempt-1') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse(attempt));
      }
      return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
    });

    render(
      <MemoryRouter initialEntries={['/assessments/attempts/attempt-1']}>
        <Routes>
          <Route
            path="/assessments/attempts/:attemptId"
            element={<AssessmentAttemptPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('2 unanswered questions will be marked incorrect.'),
    ).toBeDefined();
  });

  it('shows a submission error when submit fails', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/attempt-1/submit') && method(init) === 'POST') {
        return Promise.resolve(
          jsonResponse({ detail: 'Unable to submit right now.' }, 500, false),
        );
      }
      if (url.endsWith('/attempts/attempt-1') && method(init) === 'GET') {
        return Promise.resolve(jsonResponse(attempt));
      }
      return Promise.resolve(jsonResponse({ detail: 'Not found' }, 404, false));
    });

    render(
      <MemoryRouter initialEntries={['/assessments/attempts/attempt-1']}>
        <Routes>
          <Route
            path="/assessments/attempts/:attemptId"
            element={<AssessmentAttemptPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText('Which keyword defines a function?');
    fireEvent.click(screen.getByRole('button', { name: 'Submit assessment' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm submit' }));

    expect(await screen.findByText('Unable to submit right now.')).toBeDefined();
  });
});

describe('Assessment result', () => {
  it('shows the score and a per-question review', async () => {
    fetchMock.mockResolvedValue(jsonResponse(result));
    render(
      <MemoryRouter initialEntries={['/assessments/attempts/attempt-1/result']}>
        <Routes>
          <Route
            path="/assessments/attempts/:attemptId/result"
            element={<AssessmentResultPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('50.00%')).toBeDefined();
    expect(screen.getByText('Correct', { selector: 'span' })).toBeDefined();
    expect(screen.getByText('Incorrect')).toBeDefined();
    expect(screen.getByText('Basic arithmetic gives four.')).toBeDefined();
    expect(screen.getByText('1m 5s')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Retake assessment' })).toBeDefined();
    expect(screen.getByText('Not passed yet · pass mark 60%')).toBeDefined();
    expect(screen.getByText(/Your skills profile was not changed/)).toBeDefined();
  });

  it('shows a passing result and links to verified skills', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        ...result,
        score_percentage: 66.67,
        correct_answers: 2,
        passed: true,
        pass_threshold: 60,
      }),
    );
    render(
      <MemoryRouter initialEntries={['/assessments/attempts/attempt-1/result']}>
        <Routes>
          <Route
            path="/assessments/attempts/:attemptId/result"
            element={<AssessmentResultPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('66.67%')).toBeDefined();
    expect(screen.getByText('Passed · pass mark 60%')).toBeDefined();
    expect(screen.getByText(/assessment-verified record on your skills profile/)).toBeDefined();
    const link = screen.getByRole('link', { name: 'View verified skills' });
    expect(link.getAttribute('href')).toBe('/skills');
  });
});

describe('Assessment history', () => {
  it('paginates attempts and links to the correct target', async () => {
    fetchMock.mockImplementation((url: string) => {
      const parsed = new URL(url, 'http://localhost');
      const offset = Number(parsed.searchParams.get('offset') ?? 0);
      return Promise.resolve(jsonResponse(historyPage(offset)));
    });

    render(
      <MemoryRouter initialEntries={['/assessments/history']}>
        <Routes>
          <Route path="/assessments/history" element={<AssessmentHistory />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Page 1 of 2 · 12 attempts')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Resume' })).toBeDefined();
    expect(screen.getAllByText('Passed').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/pass mark 60%/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 2 · 12 attempts')).toBeDefined();
    expect(screen.getByText('Skill 11')).toBeDefined();
    expect(screen.getByText('Skill 12')).toBeDefined();
  });

  it('shows an empty state with no attempts', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ items: [], total: 0, limit: 10, offset: 0 }),
    );
    render(
      <MemoryRouter>
        <AssessmentHistory />
      </MemoryRouter>,
    );

    expect(await screen.findByText('No attempts yet')).toBeDefined();
  });
});
