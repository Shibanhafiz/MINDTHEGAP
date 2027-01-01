import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Resume } from '../pages/Resume';

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>();
  return { ...actual, api: apiMock, API_BASE_URL: '' };
});

const mockUser = { id: 'u1', full_name: 'Jane', email: 'jane@example.com', role: 'student' };
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: mockUser }),
}));

const resume = {
  id: 'r1',
  user_id: 'u1',
  original_filename: 'resume.docx',
  display_name: 'My Resume',
  file_type: 'docx',
  file_size: 1200,
  processing_status: 'completed',
  extracted_text: 'Jane Doe Python SQL',
  structured_data: { full_name: 'Jane Doe', skills: ['Python', 'SQL'] },
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const analysis = {
  id: 'a1',
  user_id: 'u1',
  resume_id: 'r1',
  job_description_id: null,
  title: 'Resume review',
  compatibility_score: 72,
  score_breakdown: { overall_score: 72 },
  skill_matches: { matched: ['python'], partial: [], missing: [] },
  keyword_analysis: { found: ['python'], missing: [], coverage_percentage: 100 },
  resume_strengths: ['Contains skills section'],
  improvement_recommendations: [{ title: 'Add a professional summary', description: 'Add summary', priority: 'high', category: 'content_addition', action: 'update_resume' }],
  analysis_metadata: {},
  created_at: '2026-01-02T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
};

function renderPage() {
  return render(<MemoryRouter><Resume /></MemoryRouter>);
}

async function waitForRewriteResumeSelection(resumeId = 'r1') {
  await waitFor(() => {
    expect((screen.getByLabelText('Resume to rewrite') as HTMLSelectElement).value).toBe(resumeId);
  });
}

describe('Resume workspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('runs resume-only analysis for selected resume and shows result', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve([resume]);
      if (url === '/api/v1/resume-analyses/') return Promise.resolve([]);
      if (url === '/api/v1/resume-analyses/a1') return Promise.resolve(analysis);
      return Promise.resolve([]);
    });
    apiMock.post.mockResolvedValueOnce(analysis);

    renderPage();

    expect((await screen.findAllByText('My Resume')).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Resume'), { target: { value: 'r1' } });
    fireEvent.change(screen.getByLabelText('Analysis title (optional)'), { target: { value: 'Resume review' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));

    await waitFor(() => {
      expect(apiMock.post).toHaveBeenCalledWith('/api/v1/resume-analyses/', { resume_id: 'r1', title: 'Resume review' });
    });

    expect((await screen.findAllByText('Resume quality score')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Resume review').length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Contains skills section')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Add a professional summary')).length).toBeGreaterThan(0);
  });

  it('shows analysis error and loads previous analysis from history', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve([resume]);
      if (url === '/api/v1/resume-analyses/') return Promise.resolve([analysis]);
      if (url === '/api/v1/resume-analyses/a1') return Promise.resolve({ ...analysis, title: 'Loaded from history' });
      return Promise.resolve([]);
    });
    apiMock.post.mockRejectedValueOnce(new Error('boom'));

    renderPage();

    expect((await screen.findAllByText('My Resume')).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Resume'), { target: { value: 'r1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run analysis' }));

    expect(await screen.findAllByText(/Failed to analyze resume/i)).not.toHaveLength(0);

    fireEvent.click(await screen.findByRole('button', { name: /Resume review/i }));
    expect((await screen.findAllByText('Loaded from history')).length).toBeGreaterThan(0);
  });

  it('links selected resume to editor deep-link route', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve([resume]);
      if (url === '/api/v1/resume-analyses/') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    renderPage();
    expect((await screen.findAllByText('My Resume')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'View' })[0]);
    const editLink = await screen.findByRole('link', { name: 'Edit & Export' });
    expect(editLink.getAttribute('href')).toBe('/resume/editor?resumeId=r1');
  });
});

  it('generates rewrite suggestion, supports accept/reject/edit, and saves accepted rewrite as a new version', async () => {
    const rewrite = {
      id: 'rw1',
      user_id: 'u1',
      resume_id: 'r1',
      job_description_id: null,
      section: 'professional_summary',
      original_content: 'Original summary text',
      rewritten_content: 'Improved summary text',
      job_title: null,
      compatibility_score: 72,
      generation_metadata: { generated_deterministically: true },
      created_at: '2026-01-03T00:00:00Z',
      updated_at: '2026-01-03T00:00:00Z',
    };

    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve([resume]);
      if (url === '/api/v1/resume-analyses/') return Promise.resolve([analysis]);
      if (url === '/api/v1/resume-rewrites/') return Promise.resolve([]);
      if (url.startsWith('/api/v1/resume-versions/?resume_id=r1')) return Promise.resolve([{ id: 'v1', content: JSON.stringify({ personal_info: { full_name: 'Jane' }, summary: 'Old summary', experiences: [], educations: [], projects: [], skills: [] }), version_number: 1 }]);
      return Promise.resolve([]);
    });
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/api/v1/resume-rewrites/') return Promise.resolve(rewrite);
      if (url === '/api/v1/resume-versions/') return Promise.resolve({ id: 'v2' });
      return Promise.resolve({});
    });

    renderPage();
    expect((await screen.findAllByText('My Resume')).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText('Resume to rewrite'), { target: { value: 'r1' } });
    fireEvent.change(screen.getByLabelText('Section to rewrite'), { target: { value: 'professional_summary' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate rewrite' }));

    await waitFor(() => {
      expect(apiMock.post).toHaveBeenCalledWith('/api/v1/resume-rewrites/', { resume_id: 'r1', section: 'professional_summary' });
    });

    expect(await screen.findByDisplayValue('Original summary text')).toBeTruthy();
    expect(screen.getByDisplayValue('Improved summary text')).toBeTruthy();

    // edit then accept
    fireEvent.change(screen.getByLabelText('Rewritten suggestion (editable before accept/save)'), { target: { value: 'Edited improved summary' } });
    fireEvent.click(screen.getByRole('button', { name: 'Accept rewrite' }));
    expect(screen.getByText(/Accepted \(editable\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save accepted as new version' }));
    await waitFor(() => {
      expect(apiMock.post).toHaveBeenCalledWith('/api/v1/resume-versions/', expect.objectContaining({
        resume_id: 'r1',
        template: 'professional',
      }));
    });
    const versionCall = apiMock.post.mock.calls.find((c: any[]) => c[0] === '/api/v1/resume-versions/');
    expect(versionCall).toBeTruthy();
    const payload = versionCall![1];
    const content = JSON.parse(payload.content);
    expect(content.summary).toBe('Edited improved summary');
    expect(content.personal_info.full_name).toBe('Jane'); // preserved base

    // reject resets draft to original suggestion
    fireEvent.click(screen.getByRole('button', { name: 'Reject / reset' }));
    expect(screen.getByDisplayValue('Improved summary text')).toBeTruthy();
  });

  it('shows rewrite generation error', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve([resume]);
      if (url === '/api/v1/resume-analyses/') return Promise.resolve([]);
      if (url === '/api/v1/resume-rewrites/') return Promise.resolve([]);
      return Promise.resolve([]);
    });
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/api/v1/resume-rewrites/') return Promise.reject(new Error('boom'));
      return Promise.resolve({});
    });

    renderPage();
    expect((await screen.findAllByText('My Resume')).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Resume to rewrite'), { target: { value: 'r1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate rewrite' }));
    expect((await screen.findAllByText(/Failed to generate rewrite/i)).length).toBeGreaterThan(0);
  });

  it('saves accepted rewrites for all supported sections without corrupting structured content', async () => {
    const sections = [
      'professional_summary',
      'work_experience',
      'project_descriptions',
      'skills',
      'achievements',
      'certifications_education',
    ];

    for (const section of sections) {
      vi.clearAllMocks();
      const rewrite = {
        id: 'rw-' + section,
        user_id: 'u1',
        resume_id: 'r1',
        job_description_id: null,
        section,
        original_content: 'Original ' + section,
        rewritten_content: 'Rewritten ' + section,
        job_title: null,
        compatibility_score: null,
        generation_metadata: {},
        created_at: '2026-01-03T00:00:00Z',
        updated_at: '2026-01-03T00:00:00Z',
      };

      apiMock.get.mockImplementation((url: string) => {
        if (url === '/api/v1/resumes/') return Promise.resolve([resume]);
        if (url === '/api/v1/resume-analyses/') return Promise.resolve([]);
        if (url === '/api/v1/resume-rewrites/') return Promise.resolve([]);
        if (url.startsWith('/api/v1/resume-versions/?resume_id=r1')) return Promise.resolve([{ id: 'v1', content: JSON.stringify({ personal_info: { full_name: 'Jane' }, summary: 'Base summary', experiences: [{ job_title: 'Dev' }], educations: [], projects: [], skills: [{ name: 'Python', category: 'technical' }] }), version_number: 1 }]);
        return Promise.resolve([]);
      });
      apiMock.post.mockImplementation((url: string) => {
        if (url === '/api/v1/resume-rewrites/') return Promise.resolve(rewrite);
        if (url === '/api/v1/resume-versions/') return Promise.resolve({ id: 'v2' });
        return Promise.resolve({});
      });

      const { unmount } = render(<MemoryRouter><Resume /></MemoryRouter>);
      await screen.findAllByText('My Resume');
      fireEvent.change(screen.getByLabelText('Resume to rewrite'), { target: { value: 'r1' } });
      fireEvent.change(screen.getByLabelText('Section to rewrite'), { target: { value: section } });
      fireEvent.click(screen.getByRole('button', { name: 'Generate rewrite' }));
      await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith('/api/v1/resume-rewrites/', { resume_id: 'r1', section }));
      await screen.findByDisplayValue('Original ' + section);
      fireEvent.click(screen.getByRole('button', { name: 'Accept rewrite' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save accepted as new version' }));

      await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith('/api/v1/resume-versions/', expect.objectContaining({ resume_id: 'r1' })));
      const versionCall = apiMock.post.mock.calls.find((c: any[]) => c[0] === '/api/v1/resume-versions/');
      const payload = versionCall![1];
      const content = JSON.parse(payload.content);

      // existing fields preserved
      expect(content.personal_info.full_name).toBe('Jane');
      expect(content.experiences[0].job_title).toBe('Dev');
      expect(content.skills[0].name).toBe('Python');

      if (section === 'professional_summary') {
        expect(content.summary).toBe('Rewritten ' + section);
      } else {
        expect(content.summary).toBe('Base summary');
        expect(content.accepted_rewrites[section].rewritten_content).toBe('Rewritten ' + section);
        expect(content.accepted_rewrites[section].original_content).toBe('Original ' + section);
      }
      unmount();
    }
  });

  it('shows rewrite history loading and lets the user reopen a saved suggestion', async () => {
    const historyRewrite = {
      id: 'rw-history',
      user_id: 'u1',
      resume_id: 'r1',
      job_description_id: null,
      section: 'work_experience',
      original_content: 'History original',
      rewritten_content: 'History improved',
      job_title: null,
      compatibility_score: null,
      generation_metadata: {},
      created_at: '2026-01-04T00:00:00Z',
      updated_at: '2026-01-04T00:00:00Z',
    };
    let resolveHistory: (value: unknown[]) => void = () => {};
    const historyPromise = new Promise<unknown[]>((resolve) => {
      resolveHistory = resolve;
    });
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve([resume]);
      if (url === '/api/v1/resume-analyses/') return Promise.resolve([]);
      if (url === '/api/v1/resume-rewrites/') return historyPromise;
      return Promise.resolve([]);
    });

    renderPage();
    expect((await screen.findAllByText('My Resume')).length).toBeGreaterThan(0);
    expect(await screen.findByText(/Loading rewrite history/i)).toBeTruthy();

    resolveHistory([historyRewrite]);
    const historyButton = await screen.findByRole('button', { name: /Work experience/i });
    fireEvent.click(historyButton);
    expect(await screen.findByDisplayValue('History original')).toBeTruthy();
    expect(screen.getByDisplayValue('History improved')).toBeTruthy();
  });

  it('shows rewrite generation loading state while the request is pending', async () => {
    const rewrite = {
      id: 'rw-loading',
      user_id: 'u1',
      resume_id: 'r1',
      job_description_id: null,
      section: 'professional_summary',
      original_content: 'Old summary',
      rewritten_content: 'New summary',
      job_title: null,
      compatibility_score: null,
      generation_metadata: {},
      created_at: '2026-01-05T00:00:00Z',
      updated_at: '2026-01-05T00:00:00Z',
    };
    let resolveRewrite: (value: unknown) => void = () => {};
    const rewritePromise = new Promise((resolve) => {
      resolveRewrite = resolve;
    });
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve([resume]);
      if (url === '/api/v1/resume-analyses/') return Promise.resolve([]);
      if (url === '/api/v1/resume-rewrites/') return Promise.resolve([]);
      return Promise.resolve([]);
    });
    apiMock.post.mockReturnValue(rewritePromise);

    renderPage();
    expect((await screen.findAllByText('My Resume')).length).toBeGreaterThan(0);
    await waitForRewriteResumeSelection();
    fireEvent.click(screen.getByRole('button', { name: 'Generate rewrite' }));
    const generatingButton = await screen.findByRole('button', { name: /Generating/i });
    expect((generatingButton as HTMLButtonElement).disabled).toBe(true);

    resolveRewrite(rewrite);
    expect(await screen.findByDisplayValue('New summary')).toBeTruthy();
  });

  it('surfaces version-load errors before creating a rewrite version', async () => {
    const rewrite = {
      id: 'rw-version-error',
      user_id: 'u1',
      resume_id: 'r1',
      job_description_id: null,
      section: 'professional_summary',
      original_content: 'Old summary',
      rewritten_content: 'New summary',
      job_title: null,
      compatibility_score: null,
      generation_metadata: {},
      created_at: '2026-01-06T00:00:00Z',
      updated_at: '2026-01-06T00:00:00Z',
    };
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve([resume]);
      if (url === '/api/v1/resume-analyses/') return Promise.resolve([]);
      if (url === '/api/v1/resume-rewrites/') return Promise.resolve([]);
      if (url.startsWith('/api/v1/resume-versions/?resume_id=r1')) return Promise.reject(new Error('versions unavailable'));
      return Promise.resolve([]);
    });
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/api/v1/resume-rewrites/') return Promise.resolve(rewrite);
      return Promise.resolve({});
    });

    renderPage();
    expect((await screen.findAllByText('My Resume')).length).toBeGreaterThan(0);
    await waitForRewriteResumeSelection();
    fireEvent.click(screen.getByRole('button', { name: 'Generate rewrite' }));
    expect(await screen.findByDisplayValue('New summary')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept rewrite' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save accepted as new version' }));

    expect(await screen.findByText(/Failed to load existing resume versions/i)).toBeTruthy();
    expect(apiMock.post).not.toHaveBeenCalledWith('/api/v1/resume-versions/', expect.anything());
  });

  it('never requests slashless resume collection endpoints during rewrite save flow', async () => {
    const rewrite = {
      id: 'rw-paths',
      user_id: 'u1',
      resume_id: 'r1',
      job_description_id: null,
      section: 'professional_summary',
      original_content: 'Old summary',
      rewritten_content: 'New summary',
      job_title: null,
      compatibility_score: null,
      generation_metadata: {},
      created_at: '2026-01-07T00:00:00Z',
      updated_at: '2026-01-07T00:00:00Z',
    };
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve([resume]);
      if (url === '/api/v1/resume-analyses/') return Promise.resolve([]);
      if (url === '/api/v1/resume-rewrites/') return Promise.resolve([]);
      if (url.startsWith('/api/v1/resume-versions/?resume_id=r1')) {
        return Promise.resolve([{ id: 'v1', content: JSON.stringify({ summary: 'Base' }), version_number: 1 }]);
      }
      return Promise.resolve([]);
    });
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/api/v1/resume-rewrites/') return Promise.resolve(rewrite);
      if (url === '/api/v1/resume-versions/') return Promise.resolve({ id: 'v2' });
      return Promise.resolve({});
    });

    renderPage();
    expect((await screen.findAllByText('My Resume')).length).toBeGreaterThan(0);
    await waitForRewriteResumeSelection();
    fireEvent.click(screen.getByRole('button', { name: 'Generate rewrite' }));
    expect(await screen.findByDisplayValue('New summary')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept rewrite' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save accepted as new version' }));
    await waitFor(() => {
      expect(apiMock.post).toHaveBeenCalledWith('/api/v1/resume-versions/', expect.objectContaining({ resume_id: 'r1' }));
    });

    const urls = [
      ...apiMock.get.mock.calls,
      ...apiMock.post.mock.calls,
      ...apiMock.patch.mock.calls,
      ...apiMock.delete.mock.calls,
    ].map((call: unknown[]) => String(call[0]));
    const slashlessCollections = [
      '/api/v1/resumes',
      '/api/v1/resume-versions',
      '/api/v1/resume-rewrites',
      '/api/v1/resume-analyses',
    ];
    for (const url of urls) {
      const pathOnly = url.split('?')[0];
      expect(slashlessCollections).not.toContain(pathOnly);
    }
    expect(urls).toContain('/api/v1/resumes/');
    expect(urls).toContain('/api/v1/resume-rewrites/');
    expect(urls.some((url) => url.startsWith('/api/v1/resume-versions/?resume_id=r1'))).toBe(true);
  });
