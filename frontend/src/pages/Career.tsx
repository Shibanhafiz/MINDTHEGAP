import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Dialog } from '../components/ui/Dialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { Loading } from '../components/ui/Loading';
import { api } from '../lib/api';
import { errorMessage, formatDateTime } from '../lib/format';
import type { GapAnalysisDetail, GapAnalysisSummary } from '../types/gapAnalysis';

export const Career = () => {
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [rawText, setRawText] = useState('');
  const [items, setItems] = useState<GapAnalysisSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get<GapAnalysisSummary[]>('/api/v1/gap-analysis?limit=50');
      setItems(data);
    } catch (err) {
      setError(errorMessage(err, 'Unable to load gap analyses.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = rawText.trim();
    if (text.length < 20) {
      setFormError('Paste a job description (at least 20 characters).');
      requestAnimationFrame(() => {
        document.getElementById('jd-raw-text')?.focus();
      });
      return;
    }
    setSubmitting(true);
    setFormError('');
    setAnnouncement('');
    try {
      const created = await api.post<GapAnalysisDetail>('/api/v1/gap-analysis/analyze', {
        title: title.trim() || null,
        company: company.trim() || null,
        raw_text: text,
      });
      setTitle('');
      setCompany('');
      setRawText('');
      setAnnouncement('Analysis ready. It has been added to the list below.');
      setItems((current) => [{
        id: created.id,
        job_description_id: created.job_description_id,
        title: created.title,
        company: created.company,
        created_at: created.created_at,
        required_skill_count: created.required_skill_count,
        preferred_skill_count: created.preferred_skill_count,
        matched_skill_count: created.matched_skill_count,
        partial_skill_count: created.partial_skill_count,
        missing_skill_count: created.missing_skill_count,
      }, ...current]);
    } catch (err) {
      setFormError(errorMessage(err, 'Unable to analyze this job description.'));
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (id: string) => {
    setDeletingId(id);
    try {
      await api.delete(`/api/v1/gap-analysis/${id}`);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(errorMessage(err, 'Unable to delete analysis.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="content-reveal">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">Career gap analysis</h1>
        <p className="text-sm text-muted mt-1 max-w-3xl">
          Paste a job or internship description to see which skills are required, what evidence you already have, and what to learn next.
          Job descriptions are treated as untrusted text.
        </p>
      </div>

      <Card className="mb-6 glass-blue" material="glass">
        <h2 className="text-lg font-semibold text-ink">Analyze a job description</h2>
        <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Job title (optional)" name="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Junior Frontend Developer" disabled={submitting} />
            <Input label="Company (optional)" name="company" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Example Labs" disabled={submitting} />
          </div>
          <div>
            <label htmlFor="jd-raw-text" className="block text-sm font-medium text-ink-muted mb-1.5">Job description</label>
            <textarea
              id="jd-raw-text"
              name="raw_text"
              aria-invalid={formError ? true : undefined}
              aria-describedby={formError ? 'jd-error' : 'jd-help'}
              className="block w-full border border-border rounded-lg px-3 py-2 text-ink min-h-[180px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent"
              rows={8}
              placeholder="Paste the job description here…"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              disabled={submitting}
            />
            <p id="jd-help" className="text-xs text-muted mt-1">Minimum 20 characters. The system extracts only skills found in the text and matches them against your existing evidence.</p>
          </div>
          {formError && <p id="jd-error" role="alert" className="text-sm text-error bg-error-light border border-error/20 rounded-lg p-3">{formError}</p>}
          <Button type="submit" loading={submitting}>{submitting ? 'Analyzing…' : 'Analyze gap'}</Button>
        </form>
      </Card>

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void load()}>Retry</Button>
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold text-ink mb-3">Previous analyses</h2>
        {items.length === 50 && (
          <p role="note" className="mb-3 text-xs text-muted">Showing the 50 most recent analyses.</p>
        )}
        {loading ? <Loading>Loading analyses…</Loading> : items.length === 0 ? (
          <Card><EmptyState title="No gap analyses yet" description="Submit a job description to see your skill match analysis." /></Card>
        ) : (
          <div className="grid gap-4">
            {items.map((item) => (
              <Card key={item.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="font-semibold text-ink">{item.title || 'Untitled job description'}</h3>
                    {item.company && <p className="text-sm text-muted">{item.company}</p>}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted mt-2">
                      <span>Analyzed: {formatDateTime(item.created_at)}</span>
                      <span>Required: {item.required_skill_count}</span>
                      <span>Preferred: {item.preferred_skill_count}</span>
                      <span>Matched: {item.matched_skill_count}</span>
                      <span>Partial: {item.partial_skill_count}</span>
                      <span>Missing: {item.missing_skill_count}</span>
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button asChild variant="secondary"><Link to={`/career/${item.id}`}>View analysis</Link></Button>
                    <Button variant="danger" disabled={deletingId === item.id} onClick={() => setPendingDeleteId(item.id)}>{deletingId === item.id ? 'Deleting…' : 'Delete'}</Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={pendingDeleteId !== null}
        onClose={() => setPendingDeleteId(null)}
        title="Delete analysis?"
        description="Remove this saved job description analysis permanently."
        confirmLabel="Delete"
        confirmVariant="danger"
        onConfirm={() => {
          const id = pendingDeleteId;
          setPendingDeleteId(null);
          if (id) void remove(id);
        }}
      >
        <p className="text-sm text-muted">This cannot be undone.</p>
      </Dialog>
    </div>
  );
};
