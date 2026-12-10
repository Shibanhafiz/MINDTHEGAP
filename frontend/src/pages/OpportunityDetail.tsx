import { useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Loading } from '../components/ui/Loading';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { Opportunity } from '../types/opportunity';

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
    if (description.trim().length < 10) { setReportErr('Please provide details (at least 10 characters).'); return; }
    setSending(true);
    try {
      await api.post('/api/v1/reports', { target_type: 'opportunity', target_id: item.id, reason, description: description.trim() });
      setReportMsg('Report submitted. An administrator can review it.');
      setDescription('');
    } catch (err) { setReportErr(err instanceof ApiError ? err.message : 'Unable to submit report.'); }
    finally { setSending(false); }
  };

  if (loading) return <Loading>Loading opportunity...</Loading>;
  if (error || !item) return <div className="max-w-lg mx-auto mt-8"><Card><p className="text-red-700 text-sm">{error || 'Opportunity not found.'}</p><Link className="text-indigo-600 text-sm mt-3 inline-block" to="/opportunities">Back to opportunities</Link></Card></div>;

  const safeUrl = item.application_url && /^https?:\/\//i.test(item.application_url) ? item.application_url : null;

  return (
    <div className="max-w-4xl">
      <Link className="text-sm text-indigo-600 hover:text-indigo-700" to="/opportunities">Back to opportunities</Link>
      <div className="mt-3 mb-6">
        <div className="flex flex-wrap gap-2 items-center mb-2">
          <h1 className="text-2xl font-bold text-slate-900">{item.title}</h1>
          <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">{item.opportunity_type}</span>
          {item.experience_level && <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">{item.experience_level}</span>}
          {expired && <span className="text-xs px-2 py-0.5 rounded bg-red-50 text-red-700">Deadline passed</span>}
        </div>
        <p className="text-slate-700">{item.company}{item.location ? ` - ${item.location}` : ''}</p>
      </div>

      <div className="grid gap-4">
        <Card>
          <h2 className="font-semibold text-slate-900 mb-2">Details</h2>
          <dl className="grid gap-3 sm:grid-cols-2 text-sm">
            <div><dt className="text-slate-500">Application deadline</dt><dd className="text-slate-900">{item.application_deadline ? formatDateTime(item.application_deadline) : 'No deadline listed'}</dd></div>
            <div><dt className="text-slate-500">Status</dt><dd className="text-slate-900">{expired ? 'Deadline passed (verify before applying)' : 'Open listing'}</dd></div>
          </dl>
          {item.description && <div className="mt-4"><h3 className="text-sm font-medium text-slate-700 mb-1">Description</h3><p className="text-sm text-slate-700 whitespace-pre-wrap">{item.description}</p></div>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div><h3 className="text-sm font-medium text-slate-700 mb-1">Required skills</h3><p className="text-sm text-slate-700">{(item.skills_required || []).length ? item.skills_required!.join(', ') : 'Not specified'}</p></div>
            <div><h3 className="text-sm font-medium text-slate-700 mb-1">Preferred skills</h3><p className="text-sm text-slate-700">{(item.preferred_skills || []).length ? item.preferred_skills!.join(', ') : 'Not specified'}</p></div>
          </div>
          <div className="mt-5">
            {expired ? (
              <p className="text-sm text-amber-800 bg-amber-50 border border-amber-100 rounded-md p-3">
                This listing's application deadline has passed. Confirm with the employer before applying.
              </p>
            ) : safeUrl ? (
              <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
                Open application link
              </a>
            ) : (
              <p className="text-sm text-slate-500">No application link provided.</p>
            )}
            <p className="text-xs text-slate-500 mt-2">External links are provided by administrators. Verify the destination before applying. Mind the Gap AI does not submit applications for you.</p>
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold text-slate-900 mb-2">Report an issue</h2>
          <p className="text-sm text-slate-600 mb-4">Report incorrect information, broken links, or inappropriate content. Reports are reviewed by administrators.</p>
          <form onSubmit={submitReport} className="space-y-3">
            <div>
              <label htmlFor={reasonId} className="block text-sm font-medium text-slate-700 mb-1.5">Reason</label>
              <select id={reasonId} className="block w-full border border-slate-300 rounded-md px-3 py-2 bg-white" value={reason} onChange={(e) => setReason(e.target.value)}>
                <option>Broken application link</option>
                <option>Incorrect or misleading information</option>
                <option>Inappropriate content</option>
                <option>Expired listing still active</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label htmlFor={detailsId} className="block text-sm font-medium text-slate-700 mb-1.5">Details</label>
              <textarea id={detailsId} className="block w-full border border-slate-300 rounded-md px-3 py-2 min-h-[90px]" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the issue..." />
            </div>
            {reportErr && <p role="alert" className="text-sm text-red-700">{reportErr}</p>}
            {reportMsg && <p className="text-sm text-green-700">{reportMsg}</p>}
            <Button type="submit" variant="secondary" disabled={sending}>{sending ? 'Submitting...' : 'Submit report'}</Button>
          </form>
        </Card>
      </div>
    </div>
  );
};
