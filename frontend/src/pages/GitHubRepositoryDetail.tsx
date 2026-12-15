import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LanguageBreakdown } from '../components/github/LanguageBreakdown';
import { TechnologyEvidenceCard } from '../components/github/TechnologyEvidenceCard';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Loading } from '../components/ui/Loading';
import { api } from '../lib/api';
import { errorMessage, formatDateTime } from '../lib/format';
import type { AnalysisDetail, AnalysisHistoryItem } from '../types/github';

export const GitHubRepositoryDetail = () => {
  const { repositoryId = '' } = useParams();
  const [detail, setDetail] = useState<AnalysisDetail | null>(null);
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [analysis, analyses] = await Promise.all([
        api.get<AnalysisDetail>(`/api/v1/github/repositories/${repositoryId}`),
        api.get<AnalysisHistoryItem[]>(`/api/v1/github/repositories/${repositoryId}/analyses`),
      ]);
      setDetail(analysis);
      setHistory(analyses);
    } catch (err) {
      setError(errorMessage(err, 'Unable to load this repository analysis.'));
    } finally {
      setLoading(false);
    }
  }, [repositoryId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get<AnalysisDetail>(`/api/v1/github/repositories/${repositoryId}`),
      api.get<AnalysisHistoryItem[]>(`/api/v1/github/repositories/${repositoryId}/analyses`),
    ])
      .then(([analysis, analyses]) => {
        if (!active) return;
        setDetail(analysis);
        setHistory(analyses);
        setError('');
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, 'Unable to load this repository analysis.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repositoryId]);

  if (loading) {
    return <Loading>Loading analysis…</Loading>;
  }

  if (error || !detail) {
    return (
      <div>
        <div role="alert" className="mb-4 flex items-center justify-between gap-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{error || 'Analysis not found.'}</span>
          <Button variant="secondary" onClick={() => void load()}>
            Retry
          </Button>
        </div>
        <Button asChild variant="ghost">
          <Link to="/github">Back to GitHub</Link>
        </Button>
      </div>
    );
  }

  const repo = detail.repository;
  const structureFiles = detail.files.filter((f) => f.evidence_category === 'structure');
  const dependencyFiles = detail.files.filter((f) => f.evidence_category === 'dependency' || f.evidence_category === 'tooling');

  return (
    <div>
      <div className="mb-6">
        <Link to="/github" className="text-sm text-accent hover:underline">
          ← Back to repositories
        </Link>
        <h1 className="text-2xl font-semibold text-ink mt-3">
          {repo.github_owner}/{repo.repository_name}
        </h1>
        <p className="text-sm text-muted mt-1 break-all">{repo.repository_url}</p>
      </div>

      <div className="grid gap-6">
        <Card>
          <h2 className="text-lg font-semibold text-ink">Repository overview</h2>
          {repo.description && <p className="text-sm text-ink-muted mt-2">{repo.description}</p>}
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-4 text-sm">
            <div><dt className="text-muted">Primary language</dt><dd className="text-ink font-medium">{repo.primary_language ?? '—'}</dd></div>
            <div><dt className="text-muted">Default branch</dt><dd className="text-ink font-medium">{repo.default_branch}</dd></div>
            <div><dt className="text-muted">Visibility</dt><dd className="text-ink font-medium">{repo.visibility}</dd></div>
            <div><dt className="text-muted">Stars</dt><dd className="text-ink font-medium">{repo.stars_count ?? '—'}</dd></div>
            <div><dt className="text-muted">Forks</dt><dd className="text-ink font-medium">{repo.forks_count ?? '—'}</dd></div>
            <div><dt className="text-muted">Open issues</dt><dd className="text-ink font-medium">{repo.open_issues_count ?? '—'}</dd></div>
            <div><dt className="text-muted">Last analyzed</dt><dd className="text-ink font-medium">{detail.analyzed_at ? formatDateTime(detail.analyzed_at) : '—'}</dd></div>
            <div><dt className="text-muted">Analysis status</dt><dd className="text-ink font-medium">{detail.status}</dd></div>
            <div><dt className="text-muted">Detected technologies</dt><dd className="text-ink font-medium">{detail.technologies.length}</dd></div>
          </dl>
          {detail.summary && <p className="text-sm text-muted mt-4 border-t border-border-light pt-4">{detail.summary}</p>}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-ink">Programming languages</h2>
          <p className="text-sm text-muted mt-1 mb-4">Language bytes reported by the GitHub API.</p>
          <LanguageBreakdown languages={detail.languages} />
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-ink">Detected technologies and skill evidence</h2>
          <p className="text-sm text-muted mt-1 mb-4">
            Technologies are detected from repository files and dependency manifests. Evidence is not proof of proficiency or individual authorship.
          </p>
          {detail.technologies.length === 0 ? (
            <p className="text-sm text-muted">No supported technologies were detected from the inspected files.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {detail.technologies.map((tech) => (
                <TechnologyEvidenceCard key={tech.technology_name} item={tech} />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-ink">Dependency and configuration evidence</h2>
          <p className="text-sm text-muted mt-1 mb-4">Files inspected for dependency and tooling evidence.</p>
          {dependencyFiles.length === 0 ? (
            <p className="text-sm text-muted">No dependency or tooling files were detected.</p>
          ) : (
            <ul className="text-sm text-ink-muted space-y-1">
              {dependencyFiles.map((file) => (
                <li key={file.file_path} className="font-mono text-xs bg-surface-secondary border border-border-light rounded px-2 py-1 break-all">
                  {file.file_path} <span className="text-muted">({file.evidence_category})</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-ink">Project structure</h2>
          <p className="text-sm text-muted mt-1 mb-4">Relevant directories and files identified in the repository tree.</p>
          {structureFiles.length === 0 ? (
            <p className="text-sm text-muted">No notable project structure was detected.</p>
          ) : (
            <ul className="text-sm text-ink-muted space-y-1">
              {structureFiles.map((file) => (
                <li key={file.file_path} className="font-mono text-xs bg-surface-secondary border border-border-light rounded px-2 py-1 break-all">
                  {file.file_path}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-ink">README summary</h2>
          <p className="text-sm text-muted mt-1 mb-4">
            Extracted from the repository README as untrusted text. README claims are not treated as confirmed technical evidence.
          </p>
          {detail.readme_summary ? (
            <p className="text-sm text-ink-muted whitespace-pre-wrap">{detail.readme_summary}</p>
          ) : (
            <p className="text-sm text-muted">No README summary available.</p>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-ink">Limitations</h2>
          <ul className="mt-3 list-disc pl-5 text-sm text-ink-muted space-y-1">
            {detail.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
            <li>Only public GitHub repositories are supported. Private repositories require a future secure OAuth flow.</li>
            <li>GitHub API rate limits may prevent analysis during heavy use.</li>
            <li>Detection is deterministic and based on supported files and manifests; unsupported stacks may be missed.</li>
          </ul>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-ink">Analysis history</h2>
          <p className="text-sm text-muted mt-1 mb-4">Previous analyses for this repository.</p>
          {history.length === 0 ? (
            <p className="text-sm text-muted">No analysis history.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-muted border-b border-border">
                    <th className="py-2 pr-4 font-medium">Analyzed</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 font-medium">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((item) => (
                    <tr key={item.id} className="border-b border-border-light align-top">
                      <td className="py-2 pr-4 text-ink-muted whitespace-nowrap">{formatDateTime(item.analyzed_at)}</td>
                      <td className="py-2 pr-4 text-ink-muted">{item.status}</td>
                      <td className="py-2 text-muted">{item.summary ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
