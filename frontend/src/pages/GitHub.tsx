import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { Loading } from '../components/ui/Loading';
import { api } from '../lib/api';
import { errorMessage, formatDateTime } from '../lib/format';
import type { AnalysisDetail, RepositorySummary } from '../types/github';

function normalizeUrl(value: string): string {
  return value.trim();
}

export const GitHub = () => {
  const [items, setItems] = useState<RepositorySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [url, setUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get<RepositorySummary[]>('/api/v1/github/repositories');
      setItems(data);
    } catch (err) {
      setError(errorMessage(err, 'Unable to load repositories.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .get<RepositorySummary[]>('/api/v1/github/repositories')
      .then((data) => {
        if (active) {
          setItems(data);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, 'Unable to load repositories.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const repositoryUrl = normalizeUrl(url);
    if (!repositoryUrl) {
      setFormError('Enter a public GitHub repository URL.');
      requestAnimationFrame(() => {
        document.querySelector<HTMLInputElement>('input[name="repository_url"]')?.focus();
      });
      return;
    }
    setSubmitting(true);
    setFormError('');
    setSuccess('');
    try {
      const detail = await api.post<AnalysisDetail>('/api/v1/github/repositories/analyze', {
        repository_url: repositoryUrl,
      });
      setSuccess(`Analyzed ${detail.repository.github_owner}/${detail.repository.repository_name}.`);
      setUrl('');
      await load();
    } catch (err) {
      setFormError(errorMessage(err, 'Unable to analyze this repository.'));
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (repo: RepositorySummary) => {
    if (!window.confirm(`Delete ${repo.github_owner}/${repo.repository_name} and its analysis history?`)) {
      return;
    }
    setDeletingId(repo.id);
    setError('');
    try {
      await api.delete(`/api/v1/github/repositories/${repo.id}`);
      setItems((current) => current.filter((item) => item.id !== repo.id));
    } catch (err) {
      setError(errorMessage(err, 'Unable to delete this repository.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="content-reveal">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">GitHub Repository Analysis</h1>
        <p className="text-sm text-muted mt-1 max-w-3xl">
          Analyze public GitHub repositories to see the technologies your projects demonstrate.
          Repository evidence is not proof of individual authorship or proficiency.
        </p>
      </div>

      <Card className="mb-6">
        <h2 className="text-lg font-semibold text-ink">Analyze a public repository</h2>
        <p className="text-sm text-muted mt-1">
          Paste a public GitHub repository URL. Private repositories and GitHub login are not
          supported in this version.
        </p>
        <form onSubmit={submit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Input
              label="Repository URL"
              name="repository_url"
              type="url"
              autoComplete="url"
              spellCheck={false}
              placeholder="https://github.com/owner/repository"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={submitting}
            />
          </div>
          <Button type="submit" loading={submitting}>
            {submitting ? 'Analyzing…' : 'Analyze repository'}
          </Button>
        </form>
        {formError && (
          <p role="alert" className="mt-3 text-sm text-error bg-error-light border border-error/20 rounded-lg p-3">
            {formError}
          </p>
        )}
        {success && (
          <p role="status" className="mt-3 text-sm text-success bg-green-50 border border-green-100 rounded-lg p-3">
            {success}
          </p>
        )}
      </Card>

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{error}</span>
          <Button variant="secondary" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <Loading>Loading repositories…</Loading>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            title="No repositories analyzed yet"
            description="Add a public GitHub repository URL to see detected languages, technologies, and skill evidence."
          />
        </Card>
      ) : (
        <div className="grid gap-4">
          {items.map((repo) => (
            <Card key={repo.id}>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-semibold text-ink">
                      {repo.github_owner}/{repo.repository_name}
                    </h3>
                    {repo.primary_language && (
                      <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-muted">
                        {repo.primary_language}
                      </span>
                    )}
                  </div>
                  {repo.description && (
                    <p className="text-sm text-muted mt-1 break-words">{repo.description}</p>
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted mt-3">
                    <span>Status: {repo.analysis_status ?? 'unknown'}</span>
                    <span>Detected technologies: {repo.detected_technologies_count}</span>
                    <span>
                      Last analyzed:{' '}
                      {repo.last_analyzed_at ? formatDateTime(repo.last_analyzed_at) : '—'}
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-2 break-all">{repo.repository_url}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button asChild variant="secondary">
                    <Link to={`/github/${repo.id}`}>View analysis</Link>
                  </Button>
                  <Button
                    variant="danger"
                    disabled={deletingId === repo.id}
                    onClick={() => void remove(repo)}
                  >
                    {deletingId === repo.id ? 'Deleting…' : 'Delete'}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {!loading && items.length >= 100 && (
        <p role="note" className="text-xs text-muted mt-4">
          Showing the first {items.length} repositories. Analyze or remove repositories to change which ones appear here.
        </p>
      )}
    </div>
  );
};
