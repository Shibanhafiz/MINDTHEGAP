import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ResumeEditor } from '../pages/ResumeEditor';
import { ApiError } from '../lib/api';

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

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1', full_name: 'Jane', email: 'jane@example.com', role: 'student' } }),
}));

const resumes = [
  { id: 'r1', display_name: 'Resume One', file_type: 'docx' },
  { id: 'r2', display_name: 'Resume Two', file_type: 'pdf' },
];

function renderEditor(initialEntry = '/resume/editor?resumeId=r2') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/resume/editor" element={<ResumeEditor />} />
        <Route path="/resume" element={<div>Resume Workspace</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ResumeEditor integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // @ts-expect-error - jsdom
    global.URL.createObjectURL = vi.fn(() => 'blob:1');
    // @ts-expect-error - jsdom
    global.URL.revokeObjectURL = vi.fn();
  });

  it('deep-links requested resume and supports manual selection without query param', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve(resumes);
      if (url.startsWith('/api/v1/resume-versions/?resume_id=')) return Promise.resolve([]);
      return Promise.resolve({});
    });

    renderEditor('/resume/editor?resumeId=r2');
    expect((await screen.findAllByText(/Resume Two/i)).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByDisplayValue('r1'));
    expect((await screen.findAllByText(/Resume One/i)).length).toBeGreaterThan(0);
  });

  it('shows invalid deep-link notice and back-to-resume action', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve(resumes);
      if (url.startsWith('/api/v1/resume-versions/?resume_id=')) return Promise.resolve([]);
      return Promise.resolve({});
    });

    renderEditor('/resume/editor?resumeId=missing');
    expect((await screen.findAllByText(/requested resume was not found/i)).length).toBeGreaterThan(0);
    const back = screen.getByRole('link', { name: /Back to Resume/i });
    expect(back.getAttribute('href')).toBe('/resume');
  });

  it('handles version 503, preview, and export blob with correct contract', async () => {
    const blob = new Blob(['pdf'], { type: 'application/pdf' });
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve(resumes);
      if (url.startsWith('/api/v1/resume-versions/?resume_id=r1')) {
        return Promise.reject(new ApiError('Resume version storage is unavailable. Apply required resume migrations.', 503));
      }
      if (url.startsWith('/api/v1/resume-preview?')) {
        return Promise.resolve({ html: '<div>Preview</div>', css: 'body{}', template: 'professional' });
      }
      return Promise.resolve({});
    });
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/api/v1/resume-export/export/pdf') return Promise.resolve(blob);
      return Promise.resolve({});
    });

    renderEditor('/resume/editor');
    expect((await screen.findAllByText('Resume Editor')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByDisplayValue('r1'));

    expect((await screen.findAllByText(/migration pending/i)).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Preview & Export/i }));
    await waitFor(() => {
      expect(apiMock.get).toHaveBeenCalledWith(expect.stringContaining('/api/v1/resume-preview?resume_id=r1'));
    });

    const exportBtn = await screen.findByRole('button', { name: 'Export as PDF' });
    fireEvent.click(exportBtn);
    await waitFor(() => {
      expect(apiMock.post).toHaveBeenCalledWith(
        '/api/v1/resume-export/export/pdf',
        { resume_id: 'r1', template: 'professional' },
        { responseType: 'blob' }
      );
    });
  });
});

  it('restores a selected version into the editor and exports that version when clean', async () => {
    const blob = new Blob(['pdf'], { type: 'application/pdf' });
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve(resumes);
      if (url === '/api/v1/resume-versions/?resume_id=r1') {
        return Promise.resolve([
          { id: 'v1', name: 'Saved Version', version_number: 1, template: 'modern', created_at: '2026-01-01T00:00:00Z' },
        ]);
      }
      if (url === '/api/v1/resume-versions/v1') {
        return Promise.resolve({
          id: 'v1',
          name: 'Saved Version',
          version_number: 1,
          template: 'modern',
          content: JSON.stringify({
            personal_info: { full_name: 'Restored Name', email: 'r@example.com', phone: '', location: '', linkedin_url: '', github_url: '', portfolio_url: '' },
            summary: 'Restored summary',
            experiences: [],
            educations: [],
            projects: [],
            skills: [{ name: 'Python', category: 'technical' }],
          }),
        });
      }
      if (url.startsWith('/api/v1/resume-preview?')) {
        return Promise.resolve({ html: '<div>Preview</div>', css: 'body{}', template: 'modern' });
      }
      return Promise.resolve({});
    });
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/api/v1/resume-export/export/pdf') return Promise.resolve(blob);
      return Promise.resolve({});
    });

    renderEditor('/resume/editor');
    await screen.findByDisplayValue('r1');
    fireEvent.click(screen.getByDisplayValue('r1'));
    fireEvent.click(screen.getByRole('button', { name: /Open Editor/i }));

    // Open version management and load version
    fireEvent.click(screen.getByRole('button', { name: /Version History/i }));
    fireEvent.click(await screen.findByText('Saved Version'));
    await waitFor(() => {
      expect(apiMock.get).toHaveBeenCalledWith('/api/v1/resume-versions/v1');
    });

    // Editor should be populated with restored content
    expect(await screen.findByDisplayValue('Restored Name')).toBeTruthy();
    expect(screen.getByDisplayValue('Restored summary')).toBeTruthy();
    expect(screen.getByText('(Active)')).toBeTruthy();

    // Preview/export should target selected version when clean
    fireEvent.click(screen.getByRole('button', { name: /Preview & Export/i }));
    await waitFor(() => {
      expect(apiMock.get).toHaveBeenCalledWith(expect.stringContaining('version_id=v1'));
    });

    fireEvent.click(screen.getByRole('button', { name: 'Export as PDF' }));
    await waitFor(() => {
      expect(apiMock.post).toHaveBeenCalledWith(
        '/api/v1/resume-export/export/pdf',
        { resume_id: 'r1', template: 'modern', version_id: 'v1' },
        { responseType: 'blob' }
      );
    });
  });

  it('keeps current editor content when version load fails and asks before replacing dirty edits', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve(resumes);
      if (url === '/api/v1/resume-versions/?resume_id=r1') {
        return Promise.resolve([
          { id: 'v1', name: 'Saved Version', version_number: 1, template: 'professional', created_at: '2026-01-01T00:00:00Z' },
        ]);
      }
      if (url === '/api/v1/resume-versions/v1') return Promise.reject(new Error('boom'));
      return Promise.resolve({});
    });

    renderEditor('/resume/editor');
    await screen.findByDisplayValue('r1');
    fireEvent.click(screen.getByDisplayValue('r1'));
    fireEvent.click(screen.getByRole('button', { name: /Open Editor/i }));

    // Make editor dirty, then open version history.
    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'My Draft' } });
    expect(screen.getByDisplayValue('My Draft')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Version History/i }));
    fireEvent.click(await screen.findByText('Saved Version'));

    // Confirmation shown and load skipped.
    expect(confirmSpy).toHaveBeenCalled();
    expect(apiMock.get).not.toHaveBeenCalledWith('/api/v1/resume-versions/v1');
    expect(screen.getByDisplayValue('My Draft')).toBeTruthy();

    // Allow load, but API fails => content preserved + error shown.
    confirmSpy.mockReturnValue(true);
    fireEvent.click(await screen.findByText('Saved Version'));
    await waitFor(() => {
      expect(apiMock.get).toHaveBeenCalledWith('/api/v1/resume-versions/v1');
    });
    expect(screen.getByDisplayValue('My Draft')).toBeTruthy();
    confirmSpy.mockRestore();
  });

  it('restores accepted rewrite notes from a saved version and keeps them visible', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve(resumes);
      if (url === '/api/v1/resume-versions/?resume_id=r1') {
        return Promise.resolve([{ id: 'v1', name: 'Saved Version', version_number: 1, template: 'professional', created_at: '2026-01-01T00:00:00Z' }]);
      }
      if (url === '/api/v1/resume-versions/v1') {
        return Promise.resolve({
          id: 'v1',
          name: 'Saved Version',
          version_number: 1,
          template: 'professional',
          content: JSON.stringify({
            personal_info: { full_name: 'Jane', email: '', phone: '', location: '', linkedin_url: '', github_url: '', portfolio_url: '' },
            summary: 'Mapped summary',
            experiences: [],
            educations: [],
            projects: [],
            skills: [],
            accepted_rewrites: {
              work_experience: { rewritten_content: 'Improved work experience text', original_content: 'Old' },
            },
          }),
        });
      }
      if (url.startsWith('/api/v1/resume-preview?')) return Promise.resolve({ html: '<div>Preview</div>', css: '', template: 'professional' });
      return Promise.resolve({});
    });

    renderEditor('/resume/editor');
    await screen.findByDisplayValue('r1');
    fireEvent.click(screen.getByDisplayValue('r1'));
    fireEvent.click(screen.getByRole('button', { name: /Open Editor/i }));
    fireEvent.click(screen.getByRole('button', { name: /Version History/i }));
    fireEvent.click(await screen.findByText('Saved Version'));

    expect(await screen.findByDisplayValue('Mapped summary')).toBeTruthy();
    expect(await screen.findByText('Improved work experience text')).toBeTruthy();
    expect(screen.getByText(/Accepted rewrite suggestions/i)).toBeTruthy();
  });

  it('applies summary/work-experience rewrites safely and keeps manual-review sections non-auto', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve(resumes);
      if (url === '/api/v1/resume-versions/?resume_id=r1') return Promise.resolve([{ id: 'v1', name: 'Saved Version', version_number: 1, template: 'professional', created_at: '2026-01-01T00:00:00Z' }]);
      if (url === '/api/v1/resume-versions/v1') {
        return Promise.resolve({
          id: 'v1', name: 'Saved Version', version_number: 1, template: 'professional',
          content: JSON.stringify({
            personal_info: { full_name: 'Jane', email: '', phone: '', location: '', linkedin_url: '', github_url: '', portfolio_url: '' },
            summary: 'Old summary',
            experiences: [{ job_title: 'Dev', company: 'Co', start_date: '', end_date: '', current: false, description: 'Old desc' }],
            educations: [], projects: [{ name: 'Proj', description: 'Old proj', technologies: '', project_url: '', github_url: '' }], skills: [],
            accepted_rewrites: {
              professional_summary: { rewritten_content: 'New summary', original_content: 'Old summary' },
              work_experience: { rewritten_content: 'New exp desc', original_content: 'Old desc' },
              achievements: { rewritten_content: 'Won award', original_content: '' },
            },
          }),
        });
      }
      if (url.startsWith('/api/v1/resume-preview?')) return Promise.resolve({ html: '<div>Preview</div>', css: '', template: 'professional' });
      return Promise.resolve({});
    });
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/api/v1/resume-versions/') return Promise.resolve({ id: 'v2', version_number: 2 });
      return Promise.resolve({});
    });

    renderEditor('/resume/editor');
    await screen.findByDisplayValue('r1');
    fireEvent.click(screen.getByDisplayValue('r1'));
    fireEvent.click(screen.getByRole('button', { name: /Open Editor/i }));
    fireEvent.click(screen.getByRole('button', { name: /Version History/i }));
    fireEvent.click(await screen.findByText('Saved Version'));
    expect(await screen.findByDisplayValue('Old summary')).toBeTruthy();

    const summaryCard = screen.getByText('New summary').closest('div');
    const summaryApply = summaryCard?.querySelector('button');
    expect(summaryApply).toBeTruthy();
    fireEvent.click(summaryApply as HTMLButtonElement);
    expect(confirmSpy).toHaveBeenCalled();
    expect(screen.getByDisplayValue('New summary')).toBeTruthy();

    confirmSpy.mockReturnValueOnce(false);
    const expTarget = screen.getByLabelText('Apply target for Work experience');
    fireEvent.change(expTarget, { target: { value: '0' } });
    const expCard = screen.getByText('New exp desc').closest('div');
    const expApply = expCard?.querySelector('button');
    fireEvent.click(expApply as HTMLButtonElement);
    expect(screen.getByDisplayValue('Old desc')).toBeTruthy();

    confirmSpy.mockReturnValue(true);
    fireEvent.click(expApply as HTMLButtonElement);
    expect(screen.getByDisplayValue('New exp desc')).toBeTruthy();
    expect(screen.getByDisplayValue('Old proj')).toBeTruthy();
    expect(screen.getAllByText(/Manual review only/i).length).toBeGreaterThan(0);
    confirmSpy.mockRestore();
  });

  it('saves resume versions with canonical trailing-slash collection URLs only', async () => {
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve(resumes);
      if (url.startsWith('/api/v1/resume-versions/?resume_id=')) return Promise.resolve([]);
      return Promise.resolve({});
    });
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/api/v1/resume-versions/') return Promise.resolve({ id: 'v2', version_number: 1 });
      return Promise.resolve({});
    });

    renderEditor('/resume/editor');
    await screen.findByDisplayValue('r1');
    fireEvent.click(screen.getByDisplayValue('r1'));
    fireEvent.click(screen.getByRole('button', { name: /Open Editor/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save Resume Version/i }));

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
      expect(slashlessCollections).not.toContain(url.split('?')[0]);
    }
    expect(urls).toContain('/api/v1/resumes/');
    expect(urls).toContain('/api/v1/resume-versions/');
    expect(urls.some((url) => url.startsWith('/api/v1/resume-versions/?resume_id='))).toBe(true);
  });

  it('renders preview in a sandboxed iframe (no script execution surface)', async () => {
    const previewHtml = '<html><body><h1>AT&amp;T &lt;b&gt;bold&lt;/b&gt;</h1><script>window.__xss=1</script></body></html>';
    const version = { id: 'v1', name: 'Version 1', version: 1, content: '{}', template: 'modern', created_at: '2026-01-01T00:00:00Z' };
    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve(resumes);
      if (url.startsWith('/api/v1/resume-versions/?resume_id=')) return Promise.resolve([version]);
      if (url === '/api/v1/resume-versions/v1') return Promise.resolve(version);
      if (url.startsWith('/api/v1/resume-preview?')) return Promise.resolve({ html: previewHtml, css: '', template: 'modern' });
      return Promise.resolve({});
    });

    renderEditor('/resume/editor');
    await screen.findByDisplayValue('r1');
    fireEvent.click(screen.getByDisplayValue('r1'));
    fireEvent.click(screen.getByRole('button', { name: /Open Editor/i }));
    fireEvent.click(screen.getByRole('button', { name: /Version History/i }));
    fireEvent.click(await screen.findByText('Version 1'));
    await waitFor(() => {
      expect(apiMock.get).toHaveBeenCalledWith('/api/v1/resume-versions/v1');
    });
    fireEvent.click(screen.getByRole('button', { name: /Preview & Export/i }));

    const frame = await screen.findByTitle('Resume preview') as HTMLIFrameElement;
    expect(frame.tagName.toLowerCase()).toBe('iframe');
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('srcdoc')).toContain('&lt;b&gt;bold&lt;/b&gt;');
    expect(frame.getAttribute('srcdoc')).not.toContain('<b>bold</b>');
  });

  it('preserves unapplied accepted_rewrites metadata when saving a new version', async () => {
    const versionWithNotes = {
      id: 'v-note',
      name: 'Version 1',
      version: 1,
      content: JSON.stringify({
        personal_info: { full_name: 'Jane Doe', email: '', phone: '', location: '', linkedin_url: '', github_url: '', portfolio_url: '' },
        summary: 'Original summary',
        experiences: [],
        educations: [],
        projects: [],
        skills: [],
        accepted_rewrites: {
          work_experience: {
            rewritten_content: 'Improved work experience text',
            original_content: 'Old work experience text',
          },
        },
      }),
      template: 'professional',
      created_at: '2026-01-01T00:00:00Z',
    };

    apiMock.get.mockImplementation((url: string) => {
      if (url === '/api/v1/resumes/') return Promise.resolve(resumes);
      if (url.startsWith('/api/v1/resume-versions/?resume_id=')) return Promise.resolve([versionWithNotes]);
      if (url === '/api/v1/resume-versions/v-note') return Promise.resolve(versionWithNotes);
      return Promise.resolve({});
    });
    apiMock.post.mockImplementation((url: string) => {
      if (url === '/api/v1/resume-versions/') return Promise.resolve({ id: 'v2', version_number: 2 });
      return Promise.resolve({});
    });

    renderEditor('/resume/editor');
    await screen.findByDisplayValue('r1');
    fireEvent.click(screen.getByDisplayValue('r1'));
    fireEvent.click(screen.getByRole('button', { name: /Open Editor/i }));
    fireEvent.click(screen.getByRole('button', { name: /Version History/i }));
    fireEvent.click(await screen.findByText('Version 1'));
    await waitFor(() => {
      expect(apiMock.get).toHaveBeenCalledWith('/api/v1/resume-versions/v-note');
    });

    await screen.findByText(/Accepted rewrite suggestions/i);
    expect(screen.getByText('Improved work experience text')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Save Resume Version/i }));
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith('/api/v1/resume-versions/', expect.any(Object)));

    const saveCall = apiMock.post.mock.calls.find((c: unknown[]) => c[0] === '/api/v1/resume-versions/');
    const payload = (saveCall?.[1] as { content?: string })?.content;
    const parsed = JSON.parse(payload || '{}');
    expect(parsed.accepted_rewrites?.work_experience?.rewritten_content).toBe('Improved work experience text');
    expect(parsed.summary).toBe('Original summary');
  });
