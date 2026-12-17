import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GitHub } from '../pages/GitHub';
import { GitHubRepositoryDetail } from '../pages/GitHubRepositoryDetail';
import { API_BASE_URL } from '../lib/api';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

const repo = {
  id: 'repo-1',
  github_owner: 'octocat',
  repository_name: 'hello-world',
  repository_url: 'https://github.com/octocat/hello-world',
  description: 'Sample repo',
  primary_language: 'Python',
  stars_count: 2,
  forks_count: 1,
  open_issues_count: 3,
  repository_size: 42,
  default_branch: 'main',
  visibility: 'public',
  last_analyzed_at: '2026-01-01T10:00:00Z',
  analysis_status: 'completed',
  detected_technologies_count: 2,
  updated_at: '2026-01-01T10:00:00Z',
};

const detail = {
  id: 'analysis-1',
  repository: repo,
  status: 'completed',
  analyzed_at: '2026-01-01T10:00:00Z',
  completed_at: '2026-01-01T10:00:10Z',
  summary: 'Analyzed hello-world.',
  readme_summary: 'A sample project.',
  languages: [{ language_name: 'Python', bytes_count: 7000, percentage: 70 }],
  technologies: [
    {
      technology_name: 'React',
      skill_id: 'skill-react',
      skill_name: 'React',
      detection_source: 'dependency',
      evidence_description: 'react listed in package.json dependencies/devDependencies',
      confidence_level: 'strong',
    },
  ],
  files: [
    { file_path: 'frontend/package.json', file_type: 'config', evidence_category: 'dependency' },
    { file_path: 'frontend/', file_type: 'directory', evidence_category: 'structure' },
  ],
  warnings: ['Repository evidence is not proof of individual authorship.'],
};

describe('GitHub analysis', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    document.cookie = 'mtg_csrf_token=test-csrf; path=/';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads repositories and shows empty state', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    render(
      <MemoryRouter>
        <GitHub />
      </MemoryRouter>,
    );
    expect(await screen.findByText('No repositories analyzed yet')).toBeDefined();
  });

  it('validates and submits repository URL', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse([repo]))
      .mockResolvedValueOnce(jsonResponse(detail, 201))
      .mockResolvedValueOnce(jsonResponse([repo]));

    render(
      <MemoryRouter>
        <GitHub />
      </MemoryRouter>,
    );

    await screen.findByText('octocat/hello-world');
    fireEvent.change(screen.getByLabelText('Repository URL'), {
      target: { value: 'https://github.com/octocat/hello-world' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Analyze repository' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `${API_BASE_URL}/api/v1/github/repositories/analyze`,
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('shows analysis error', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ detail: 'Repository not found.' }, 404, false));

    render(
      <MemoryRouter>
        <GitHub />
      </MemoryRouter>,
    );
    await screen.findByText('No repositories analyzed yet');
    fireEvent.change(screen.getByLabelText('Repository URL'), {
      target: { value: 'https://github.com/octocat/missing' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Analyze repository' }));
    expect(await screen.findByText('Repository not found.')).toBeDefined();
  });

  it('renders repository detail', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(detail))
      .mockResolvedValueOnce(jsonResponse([{ id: 'analysis-1', status: 'completed', analyzed_at: '2026-01-01T10:00:00Z', completed_at: '2026-01-01T10:00:10Z', summary: 'Analyzed hello-world.' }]));

    render(
      <MemoryRouter initialEntries={['/github/repo-1']}>
        <Routes>
          <Route path="/github/:repositoryId" element={<GitHubRepositoryDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('octocat/hello-world')).toBeDefined();
    expect(screen.getByText('Programming languages')).toBeDefined();
    expect(screen.getByText('React')).toBeDefined();
    expect(screen.getAllByText('Strong evidence').length).toBeGreaterThan(0);
    expect(screen.getByText('A sample project.')).toBeDefined();
    expect(screen.getByText('Analysis history')).toBeDefined();
  });
});
