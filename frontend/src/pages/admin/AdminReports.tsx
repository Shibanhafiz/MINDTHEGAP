import { useCallback, useEffect, useId, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Loading } from '../../components/ui/Loading';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { Report, ReportList } from '../../types/report';

const statuses = ['open', 'under_review', 'resolved', 'dismissed'] as const;

export const AdminReports = () => {
  const statusFilterId = useId();
  const [items, setItems] = useState<Report[]>([]);
  const [status, setStatus] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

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
    setBusyId(report.id); setError('');
    try {
      const updated = await api.patch<Report>(`/api/v1/reports/admin/${report.id}`, { status: nextStatus, resolution_note: notes[report.id] || null });
      setItems((cur) => cur.map(r => r.id === updated.id ? updated : r));
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to update report.'); }
    finally { setBusyId(null); }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
        <p className="text-sm text-slate-600 mt-1">Review user-submitted reports and record a resolution.</p>
      </div>

      <Card className="mb-4">
        <div className="flex gap-3 items-end">
          <div>
            <label htmlFor={statusFilterId} className="block text-sm font-medium text-slate-700 mb-1.5">Filter by status</label>
            <select id={statusFilterId} className="border border-slate-300 rounded-md px-3 py-2 bg-white" value={status} onChange={(e) => { setStatus(e.target.value); void load(e.target.value); }}>
              <option value="">All</option>
              {statuses.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
      </Card>

      {error && <div className="mb-4 bg-red-50 border border-red-100 text-red-800 rounded-md p-4 text-sm">{error}</div>}
      {loading ? <Loading>Loading reports...</Loading> : (
        <div className="space-y-3">
          {items.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap gap-2 items-center mb-2">
                <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">{r.target_type}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">{r.status}</span>
                <span className="text-xs text-slate-500">{formatDateTime(r.created_at)}</span>
              </div>
              <p className="font-medium text-slate-900">{r.reason}</p>
              <p className="text-sm text-slate-600 mt-1 whitespace-pre-wrap">{r.description}</p>
              {r.target_id && <p className="text-xs text-slate-500 mt-2">Target ID: {r.target_id}</p>}
              <p className="text-xs text-slate-500 mt-1">Reporter: {r.reporter_user_id}</p>
              <div className="mt-3">
                <label htmlFor={`resolution-${r.id}`} className="block text-sm font-medium text-slate-700 mb-1.5">Resolution note</label>
                <textarea id={`resolution-${r.id}`} className="block w-full border border-slate-300 rounded-md px-3 py-2 text-sm min-h-[70px]" value={notes[r.id] ?? r.resolution_note ?? ''} onChange={(e) => setNotes((cur) => ({ ...cur, [r.id]: e.target.value }))} placeholder="Optional note for the resolution..." />
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                <Button variant="secondary" disabled={busyId === r.id} onClick={() => void update(r, 'under_review')}>Mark under review</Button>
                <Button variant="secondary" disabled={busyId === r.id} onClick={() => void update(r, 'resolved')}>Resolve</Button>
                <Button variant="secondary" disabled={busyId === r.id} onClick={() => void update(r, 'dismissed')}>Dismiss</Button>
                <Button variant="secondary" disabled={busyId === r.id} onClick={() => void update(r, 'open')}>Reopen</Button>
              </div>
            </Card>
          ))}
          {items.length === 0 && <Card><p className="text-sm text-slate-500">No reports found.</p></Card>}
        </div>
      )}
    </div>
  );
};
