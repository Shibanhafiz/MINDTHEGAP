import { useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Loading } from '../components/ui/Loading';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import {
  evidenceKindLabel,
  experienceLevelLabel,
  opportunityTypeLabel,
  relevanceLevelLabel,
  workModeLabel,
} from '../types/opportunity';
import type { EvidenceKind, Opportunity, RelevanceLevel } from '../types/opportunity';

const relevanceVariant: Record<RelevanceLevel, 'strong' | 'moderate' | 'limited' | 'neutral'> = {
  strong: 'strong',
  moderate: 'moderate',
  limited: 'limited',
  unscored: 'neutral',
};

function EvidenceList({ items }: { items: { skill_name: string; evidence: EvidenceKind[] }[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((match) => (
        <li key={match.skill_name} className="rounded bg-surface-tertiary px-2 py-0.5 text-xs text-ink">
          <span className="font-medium">{match.skill_name}</span>
          {' · '}
          {match.evidence.map((kind) => evidenceKindLabel[kind]).join(', ')}
        </li>
      ))}
    </ul>
  );
}

export const OpportunityDetail = () => {
  const reasonId = useId();
  const detailsId = useId();
  const { opportunityId } = useParams();
  const [item, setItem] = useState<Opportunity | null>(null);
  const [expired, setExpired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('Broken application link');
  const [description, setDescription] = useState('');
  const [reportMsg, setReportMsg] = useState('');
  const [reportErr, setReportErr] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (!opportunityId) return;
      setLoading(true); setError('');
      try {
        const data = await api.get<Opportunity>(`/api/v1/opportunities/${opportunityId}`);
        setItem(data);
        setExpired(data.application_deadline ? new Date(data.application_deadline).getTime() < Date.now() : false);
      }
      catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to load opportunity.'); }
      finally { setLoading(false); }
    };
    void load();
  }, [opportunityId]);

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setReportMsg(''); setReportErr('');
    if (description.trim().length < 10) {
      setReportErr('Please provide details (at least 10 characters).');
      requestAnimationFrame(() => document.getElementById(detailsId)?.focus());
      return;
    }
    setSending(true);
    try {
      await api.post('/api/v1/reports', { target_type: 'opportunity', target_id: item.id, reason, description: description.trim() });
      setReportMsg('Report submitted. An administrator can review it.');
      setDescription('');
    } catch (err) { setReportErr(err instanceof ApiError ? err.message : 'Unable to submit report.'); }
    finally { setSending(false); }
  };

  if (loading) return <Loading>Loading opportunity…</Loading>;
  if (error || !item) return <div className="max-w-lg mx-auto mt-8"><Card><p className="text-error text-sm">{error || 'Opportunity not found.'}</p><Link className="text-accent text-sm mt-3 inline-block" to="/opportunities">Back to opportunities</Link></Card></div>;

  const safeUrl = item.application_url && /^https?:\/\//i.test(item.application_url) ? item.application_url : null;
  const relevance = item.relevance;

  return (
    <div className="max-w-4xl">
      <Link className="text-sm text-accent hover:text-accent" to="/opportunities">Back to opportunities</Link>
      <div className="mt-3 mb-6">
        <div className="flex flex-wrap gap-2 items-center mb-2">
          <h1 className="min-w-0 break-words text-2xl font-semibold text-ink">{item.title}</h1>
          <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{opportunityTypeLabel(item.opportunity_type)}</span>
          {item.experience_level && <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{experienceLevelLabel(item.experience_level)}</span>}
          {item.work_mode && <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{workModeLabel(item.work_mode)}</span>}
          {expired && <span className="text-xs px-2 py-0.5 rounded bg-red-50 text-error">Deadline passed</span>}
        </div>
        <p className="text-ink-muted break-words">{item.company}{item.location ? ` - ${item.location}` : ''}</p>
      </div>

      <div className="grid gap-4">
        {relevance && (
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h2 className="font-semibold text-ink">Your fit for this opportunity</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={relevanceVariant[relevance.level]}>
                  {relevanceLevelLabel[relevance.level]}
                </Badge>
                {relevance.match_score != null && (
                  <span className="text-sm font-semibold text-ink tabular-nums">
                    {relevance.match_score}% required-skill match
                  </span>
                )}
              </div>
            </div>
            <p className="text-sm text-ink-muted">{relevance.summary}</p>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
              <div>
                <dt className="font-medium text-ink-muted mb-1.5">Required skills with evidence</dt>
                <dd>
                  {relevance.matched_required.length > 0 ? (
                    <EvidenceList items={relevance.matched_required} />
                  ) : (
                    <p className="text-muted">None yet.</p>
                  )}
                  {relevance.missing_required.length > 0 && (
                    <p className="text-xs text-muted mt-2 break-words">
                      <span className="font-medium text-ink-muted">No evidence yet:</span>{' '}
                      {relevance.missing_required.join(', ')}
                    </p>
                  )}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-ink-muted mb-1.5">Preferred skills with evidence</dt>
                <dd>
                  {relevance.matched_preferred.length > 0 ? (
                    <EvidenceList items={relevance.matched_preferred} />
                  ) : (
                    <p className="text-muted">None yet.</p>
                  )}
                  {relevance.missing_preferred.length > 0 && (
                    <p className="text-xs text-muted mt-2 break-words">
                      <span className="font-medium text-ink-muted">No evidence yet:</span>{' '}
                      {relevance.missing_preferred.join(', ')}
                    </p>
                  )}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-muted mt-4">
              Fit is calculated deterministically from your saved skills, passed assessments,
              and GitHub-detected technologies. Self-declared and GitHub-detected evidence is
              never shown as assessment-verified.{' '}
              <Link to="/skills" className="text-accent hover:underline">Review your skills</Link>
              {' · '}
              <Link to="/roadmap" className="text-accent hover:underline">Open your roadmap</Link>
            </p>
          </Card>
        )}

        <Card>
          <h2 className="font-semibold text-ink mb-2">Details</h2>
          <dl className="grid gap-3 sm:grid-cols-2 text-sm">
            <div><dt className="text-muted">Application deadline</dt><dd className="text-ink">{item.application_deadline ? formatDateTime(item.application_deadline) : 'No deadline listed'}</dd></div>
            <div><dt className="text-muted">Status</dt><dd className="text-ink">{expired ? 'Deadline passed (verify before applying)' : 'Open listing'}</dd></div>
            {item.work_mode && <div><dt className="text-muted">Work mode</dt><dd className="text-ink">{workModeLabel(item.work_mode)}</dd></div>}
            {item.eligibility && <div><dt className="text-muted">Eligibility</dt><dd className="text-ink whitespace-pre-wrap break-words">{item.eligibility}</dd></div>}
          </dl>
          {item.description && <div className="mt-4"><h3 className="text-sm font-medium text-ink-muted mb-1">Description</h3><p className="text-sm text-ink-muted whitespace-pre-wrap break-words">{item.description}</p></div>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div><h3 className="text-sm font-medium text-ink-muted mb-1">Required skills</h3><p className="text-sm text-ink-muted">{(item.skills_required || []).length ? item.skills_required!.join(', ') : 'Not specified'}</p></div>
            <div><h3 className="text-sm font-medium text-ink-muted mb-1">Preferred skills</h3><p className="text-sm text-ink-muted">{(item.preferred_skills || []).length ? item.preferred_skills!.join(', ') : 'Not specified'}</p></div>
          </div>
          <div className="mt-5">
            {expired ? (
              <p className="text-sm text-warning bg-amber-50 border border-amber-100 rounded-lg p-3">
                This listing's application deadline has passed. Confirm with the employer before applying.
              </p>
            ) : safeUrl ? (
              <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover">
                Open application link
              </a>
            ) : (
              <p className="text-sm text-muted">No application link provided.</p>
            )}
            <p className="text-xs text-muted mt-2">External links are provided by administrators. Verify the destination before applying. Mind the Gap AI does not submit applications for you.</p>
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold text-ink mb-2">Report an issue</h2>
          <p className="text-sm text-muted mb-4">Report incorrect information, broken links, or inappropriate content. Reports are reviewed by administrators.</p>
          <form onSubmit={submitReport} className="space-y-3">
            <div>
              <label htmlFor={reasonId} className="block text-sm font-medium text-ink-muted mb-1.5">Reason</label>
              <select id={reasonId} name="reason" className="block w-full border border-border rounded-lg px-3 py-2 bg-white" value={reason} onChange={(e) => setReason(e.target.value)}>
                <option>Broken application link</option>
                <option>Incorrect or misleading information</option>
                <option>Inappropriate content</option>
                <option>Expired listing still active</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label htmlFor={detailsId} className="block text-sm font-medium text-ink-muted mb-1.5">Details</label>
              <textarea id={detailsId} name="description" className="block w-full border border-border rounded-lg px-3 py-2 min-h-[90px]" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the issue…" />
            </div>
            {reportErr && <p role="alert" className="text-sm text-error">{reportErr}</p>}
            {reportMsg && <p role="status" className="text-sm text-success">{reportMsg}</p>}
            <Button type="submit" variant="secondary" disabled={sending}>{sending ? 'Submitting…' : 'Submit report'}</Button>
          </form>
        </Card>
      </div>
    </div>
  );
};
