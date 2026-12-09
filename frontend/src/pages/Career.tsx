import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { Loading } from '../components/ui/Loading';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { GapAnalysisDetail, GapAnalysisSummary } from '../types/gapAnalysis';

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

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

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get<GapAnalysisSummary[]>('/api/v1/gap-analysis');
      setItems(data);
    } catch (err) {
      setError(message(err, 'Unable to load gap analyses.'));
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
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const created = await api.post<GapAnalysisDetail>('/api/v1/gap-analysis/analyze', {
        title: title.trim() || null,
        company: company.trim() || null,
        raw_text: text,
      });
      setTitle('');
      setCompany('');
      setRawText('');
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
      setFormError(message(err, 'Unable to analyze this job description.'));
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this analysis?')) return;
    setDeletingId(id);
    try {
      await api.delete(`/api/v1/gap-analysis/${id}`);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(message(err, 'Unable to delete analysis.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Career gap analysis</h1>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Paste a job or internship description to see which skills are required, what evidence you already have, and what to learn next.
          Job descriptions are treated as untrusted text.
        </p>
      </div>

      <Card className="mb-6">
        <h2 className="text-lg font-semibold text-slate-900">Analyze a job description</h2>
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Job title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Junior Frontend Developer" disabled={submitting} />
            <Input label="Company (optional)" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Example Labs" disabled={submitting} />
          </div>
          <div>
            <label htmlFor="jd-raw-text" className="block text-sm font-medium text-slate-700 mb-1.5">Job description</label>
            <textarea
              id="jd-raw-text"
              className="block w-full border border-slate-300 rounded-md px-3 py-2 text-slate-900 min-h-[180px] focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              rows={8}
              placeholder="Paste the job description here..."
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              disabled={submitting}
            />
            <p className="text-xs text-slate-500 mt-1">Minimum 20 characters. The system extracts only skills found in the text and matches them against your existing evidence.</p>
          </div>
          {formError && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-md p-3">{formError}</p>}
          <Button type="submit" disabled={submitting}>{submitting ? 'Analyzing…' : 'Analyze gap'}</Button>
        </form>
      </Card>

      {error && <div className="mb-4 bg-red-50 border border-red-100 text-red-800 rounded-md p-4 text-sm">{error}</div>}

      <div>
        <h2 className="text-lg font-semibold text-slate-900 mb-3">Previous analyses</h2>
        {loading ? <Loading>Loading analyses…</Loading> : items.length === 0 ? (
          <Card><EmptyState title="No gap analyses yet" description="Submit a job description to see your skill match analysis." /></Card>
        ) : (
          <div className="grid gap-4">
            {items.map((item) => (
              <Card key={item.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="font-semibold text-slate-900">{item.title || 'Untitled job description'}</h3>
                    {item.company && <p className="text-sm text-slate-600">{item.company}</p>}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-2">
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
                    <Button variant="danger" disabled={deletingId === item.id} onClick={() => void remove(item.id)}>{deletingId === item.id ? 'Deleting…' : 'Delete'}</Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
