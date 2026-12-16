import { useCallback, useEffect, useId, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Loading } from '../../components/ui/Loading';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { Report, ReportList } from '../../types/report';

const statuses = ['open', 'under_review', 'resolved', 'dismissed'] as const;

/** Human labels for API enum values (never show raw snake_case to users). */
const statusLabels: Record<string, string> = {
  open: 'Open',
  under_review: 'Under review',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
};

const targetLabels: Record<string, string> = {
  opportunity: 'Opportunity',
  assessment: 'Assessment',
  repository: 'Repository',
};

export const AdminReports = () => {
  const statusFilterId = useId();
  const [items, setItems] = useState<Report[]>([]);
  const [status, setStatus] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const load = useCallback(async (s = '') => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams();
      if (s) params.set('status', s);
      const data = await api.get<ReportList>(`/api/v1/reports/admin${params.toString() ? `?${params}` : ''}`);
      setItems(data.items);
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to load reports.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    let active = true;
    api.get<ReportList>('/api/v1/reports/admin')
      .then((data) => {
        if (!active) return;
        setItems(data.items);
        setError('');
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load reports.');
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const update = async (report: Report, nextStatus: Report['status']) => {
    if (busyId) return;
    setBusyId(report.id); setBusyAction(nextStatus); setError(''); setAnnouncement('');
    try {
      const updated = await api.patch<Report>(`/api/v1/reports/admin/${report.id}`, { status: nextStatus, resolution_note: notes[report.id] || null });
      setItems((cur) => cur.map(r => r.id === updated.id ? updated : r));
      setAnnouncement(`Report marked ${statusLabels[updated.status] ?? updated.status}.`);
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to update report.'); }
    finally { setBusyId(null); setBusyAction(null); }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">Reports</h1>
        <p className="text-sm text-muted mt-1">Review user-submitted reports and record a resolution.</p>
      </div>

      <Card className="mb-4">
        <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
        <div className="flex gap-3 items-end">
          <div>
            <label htmlFor={statusFilterId} className="block text-sm font-medium text-ink-muted mb-1.5">Filter by status</label>
            <select id={statusFilterId} name="status" className="border border-border rounded-lg px-3 py-2 bg-white" value={status} onChange={(e) => { setStatus(e.target.value); void load(e.target.value); }}>
              <option value="">All</option>
              {statuses.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}
            </select>
          </div>
        </div>
      </Card>

      {error && <div role="alert" className="mb-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">{error}</div>}
      {loading ? <Loading>Loading reports…</Loading> : (
        <div className="space-y-3">
          {items.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap gap-2 items-center mb-2">
                <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{targetLabels[r.target_type] ?? r.target_type}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-accent-hover">{statusLabels[r.status] ?? r.status}</span>
                <span className="text-xs text-muted">{formatDateTime(r.created_at)}</span>
              </div>
              <p className="font-medium text-ink">{r.reason}</p>
              <p className="text-sm text-muted mt-1 whitespace-pre-wrap break-words">{r.description}</p>
              {r.target_id && <p className="text-xs text-muted mt-2">Target ID: {r.target_id}</p>}
              <p className="text-xs text-muted mt-1">Reporter: {r.reporter_user_id}</p>
              <div className="mt-3">
                <label htmlFor={`resolution-${r.id}`} className="block text-sm font-medium text-ink-muted mb-1.5">Resolution note</label>
                <textarea id={`resolution-${r.id}`} name="resolution_note" className="block w-full border border-border rounded-lg px-3 py-2 text-sm min-h-[70px]" value={notes[r.id] ?? r.resolution_note ?? ''} onChange={(e) => setNotes((cur) => ({ ...cur, [r.id]: e.target.value }))} placeholder="Optional note for the resolution…" />
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                <Button variant="secondary" loading={busyId === r.id && busyAction === 'under_review'} disabled={busyId === r.id} onClick={() => void update(r, 'under_review')}>Mark under review</Button>
                <Button variant="secondary" loading={busyId === r.id && busyAction === 'resolved'} disabled={busyId === r.id} onClick={() => void update(r, 'resolved')}>Resolve</Button>
                <Button variant="secondary" loading={busyId === r.id && busyAction === 'dismissed'} disabled={busyId === r.id} onClick={() => void update(r, 'dismissed')}>Dismiss</Button>
                <Button variant="secondary" loading={busyId === r.id && busyAction === 'open'} disabled={busyId === r.id} onClick={() => void update(r, 'open')}>Reopen</Button>
              </div>
            </Card>
          ))}
          {items.length === 0 && <Card><EmptyState title="No reports found" /></Card>}
        </div>
      )}
    </div>
  );
};
