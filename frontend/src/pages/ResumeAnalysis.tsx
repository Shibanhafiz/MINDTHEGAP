import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { errorMessage } from '../lib/format';

interface ResumeAnalysisListItem {
  id: string;
  title: string;
  compatibility_score: number | null;
  created_at: string;
}

export const ResumeAnalysis = () => {
  const [analyses, setAnalyses] = useState<ResumeAnalysisListItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadAnalyses() {
      try {
        setLoadError(null);
        const response = await api.get<ResumeAnalysisListItem[]>('/api/v1/resume-analyses/');
        setAnalyses(Array.isArray(response) ? response : []);
      } catch (err) {
        console.error('Failed to load analyses:', err);
        setLoadError(errorMessage(err, 'Failed to load analyses.'));
      } finally {
        setLoading(false);
      }
    }
    void loadAnalyses();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <div className="p-4 lg:p-6">
        <header className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Resume</p>
          <h1 className="mt-2 text-2xl font-semibold text-ink">Resume Analysis</h1>
          <p className="mt-1 text-sm text-muted">
            Compare a resume against a job description. This workflow is still being integrated.
          </p>
        </header>

        <Card className="glass-card">
          <h2 className="text-lg font-semibold text-ink mb-2">Analysis history</h2>
          {loading ? (
            <p className="text-sm text-muted">Loading analyses…</p>
          ) : loadError ? (
            <p role="alert" className="text-sm text-error">
              {loadError}
            </p>
          ) : analyses.length === 0 ? (
            <EmptyState
              title="No analyses yet"
              description="Resume analysis results will appear here when the analysis service is available."
            />
          ) : (
            <div className="space-y-3">
              {analyses.map((analysis) => (
                <div key={analysis.id} className="rounded-lg border border-border p-3">
                  <p className="font-medium text-ink">{analysis.title}</p>
                  <p className="text-xs text-muted">
                    {analysis.compatibility_score !== null
                      ? `Compatibility ${Math.round(analysis.compatibility_score)}% · `
                      : ''}
                    {new Date(analysis.created_at).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
