import { useEffect, useId, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Dialog } from '../../components/ui/Dialog';
import { HoldToConfirmButton } from '../../components/ui/HoldToConfirmButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Loading } from '../../components/ui/Loading';
import { Toggle } from '../../components/ui/Toggle';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import {
  EXPERIENCE_LEVEL_OPTIONS,
  OPPORTUNITY_TYPE_OPTIONS,
  WORK_MODE_OPTIONS,
  experienceLevelLabel,
  opportunityTypeLabel,
  workModeLabel,
} from '../../types/opportunity';
import type { Opportunity, OpportunityList, OpportunityType, WorkMode } from '../../types/opportunity';

type AdminOpportunity = Opportunity & { isExpired: boolean };

function withExpiry(o: Opportunity): AdminOpportunity {
  return {
    ...o,
    isExpired: o.application_deadline ? new Date(o.application_deadline).getTime() < Date.now() : false,
  };
}

type OppType = OpportunityType;
type Exp = '' | 'entry' | 'junior' | 'mid' | 'senior' | 'any';
type Mode = '' | WorkMode;
const empty = { title: '', company: '', description: '', opportunity_type: 'internship' as OppType, experience_level: '' as Exp, work_mode: '' as Mode, eligibility: '', location: '', skills_required: '', preferred_skills: '', application_url: '', application_deadline: '', is_published: false, is_active: true };

function toList(v: string): string[] { return v.split(',').map(s => s.trim()).filter(Boolean); }
function fromList(v: string[] | null): string { return (v || []).join(', '); }

export const AdminOpportunities = () => {
  const typeId = useId();
  const experienceId = useId();
  const workModeId = useId();
  const descriptionId = useId();
  const [items, setItems] = useState<AdminOpportunity[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.get<OpportunityList>('/api/v1/opportunities/admin?limit=100&include_inactive=true')
      .then((data) => {
        if (!active) return;
        setItems(data.items.map(withExpiry));
        setTotal(data.total);
        setError('');
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load opportunities.');
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const reset = () => { setEditingId(null); setForm(empty); setFormError(''); };
  const startEdit = (o: Opportunity) => {
    setEditingId(o.id);
    setForm({ title: o.title, company: o.company, description: o.description || '', opportunity_type: o.opportunity_type, experience_level: (o.experience_level || '') as Exp, work_mode: (o.work_mode || '') as Mode, eligibility: o.eligibility || '', location: o.location || '', skills_required: fromList(o.skills_required), preferred_skills: fromList(o.preferred_skills), application_url: o.application_url || '', application_deadline: o.application_deadline ? o.application_deadline.slice(0,16) : '', is_published: o.is_published, is_active: o.is_active });
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setFormError(''); setAnnouncement('');
    if (form.title.trim().length < 3 || form.company.trim().length < 2) {
      setFormError('Title must be at least 3 characters and company at least 2 characters.');
      requestAnimationFrame(() => {
        document.getElementById(form.title.trim().length < 3 ? 'opp-title' : 'opp-company')?.focus();
      });
      return;
    }
    const payload: Record<string, unknown> = {
      title: form.title.trim(), company: form.company.trim(), description: form.description.trim() || null,
      opportunity_type: form.opportunity_type, experience_level: form.experience_level || null,
      work_mode: form.work_mode || null, eligibility: form.eligibility.trim() || null,
      location: form.location.trim() || null, skills_required: toList(form.skills_required), preferred_skills: toList(form.preferred_skills),
      application_url: form.application_url.trim() || null,
      application_deadline: form.application_deadline ? new Date(form.application_deadline).toISOString() : null,
      is_published: form.is_published, is_active: form.is_active,
    };
    setSaving(true);
    try {
      if (editingId) {
        const updated = await api.patch<Opportunity>(`/api/v1/opportunities/${editingId}`, payload);
        setItems((cur) => cur.map(x => x.id === updated.id ? withExpiry(updated) : x));
      } else {
        const created = await api.post<Opportunity>('/api/v1/opportunities', payload);
        setItems((cur) => [withExpiry(created), ...cur].slice(0, 100));
        setTotal((cur) => cur + 1);
      }
      reset();
      setAnnouncement(editingId ? 'Opportunity updated.' : 'Opportunity created.');
    } catch (err) { setFormError(err instanceof ApiError ? err.message : 'Unable to save opportunity.'); }
    finally { setSaving(false); }
  };

  const togglePublish = async (o: Opportunity) => {
    if (busyId) return;
    setBusyId(o.id); setBusyAction('publish'); setError(''); setAnnouncement('');
    try { const updated = await api.patch<Opportunity>(`/api/v1/opportunities/${o.id}`, { is_published: !o.is_published }); setItems(cur => cur.map(x => x.id===updated.id?withExpiry(updated):x)); setAnnouncement(`${updated.title} is now ${updated.is_published ? 'published' : 'a draft'}.`); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to update opportunity.'); }
    finally { setBusyId(null); setBusyAction(null); }
  };
  const [pendingConfirm, setPendingConfirm] = useState<{ kind: 'archive' | 'delete'; opp: AdminOpportunity } | null>(null);

  const archiveOpportunity = async (o: Opportunity) => {
    if (busyId) return;
    setBusyId(o.id); setBusyAction('archive'); setError(''); setAnnouncement('');
    try { const updated = await api.patch<Opportunity>(`/api/v1/opportunities/${o.id}`, { is_active: !o.is_active, is_published: o.is_active ? false : o.is_published }); setItems(cur => cur.map(x => x.id===updated.id?withExpiry(updated):x)); setAnnouncement(`${updated.title} was ${updated.is_active ? 'restored' : 'archived'}.`); setPendingConfirm(null); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to update opportunity.'); }
    finally { setBusyId(null); setBusyAction(null); }
  };
  const removeOpportunity = async (o: Opportunity) => {
    if (busyId) return;
    setBusyId(o.id); setBusyAction('delete'); setError(''); setAnnouncement('');
    try { await api.delete(`/api/v1/opportunities/${o.id}`); setItems(cur => cur.filter(x => x.id !== o.id)); setTotal((cur) => Math.max(0, cur - 1)); setAnnouncement(`${o.title} was deleted.`); setPendingConfirm(null); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to delete opportunity.'); setPendingConfirm(null); }
    finally { setBusyId(null); setBusyAction(null); }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">Manage opportunities</h1>
        <p className="text-sm text-muted mt-1">Create and manage internships, jobs, entry-level roles, student programs, hackathons, competitions, and training listings. Publish only real, verified listings; label any demo content clearly in the description.</p>
      </div>

      <Card className="mb-6">
        <h2 className="text-lg font-semibold text-ink mb-4">{editingId ? 'Edit opportunity' : 'Create opportunity'}</h2>
        <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input id="opp-title" label="Title" name="title" value={form.title} onChange={(e) => setForm({...form, title: e.target.value})} />
            <Input id="opp-company" label="Company" name="company" value={form.company} onChange={(e) => setForm({...form, company: e.target.value})} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor={typeId} className="block text-sm font-medium text-ink-muted mb-1.5">Type</label>
              <select id={typeId} name="opportunity_type" className="block w-full border border-border rounded-lg px-3 py-2 bg-white" value={form.opportunity_type} onChange={(e) => setForm({...form, opportunity_type: e.target.value as OppType})}>
                {OPPORTUNITY_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={experienceId} className="block text-sm font-medium text-ink-muted mb-1.5">Experience level</label>
              <select id={experienceId} name="experience_level" className="block w-full border border-border rounded-lg px-3 py-2 bg-white" value={form.experience_level} onChange={(e) => setForm({...form, experience_level: e.target.value as Exp})}>
                <option value="">Not specified</option>
                {EXPERIENCE_LEVEL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={workModeId} className="block text-sm font-medium text-ink-muted mb-1.5">Work mode</label>
              <select id={workModeId} name="work_mode" className="block w-full border border-border rounded-lg px-3 py-2 bg-white" value={form.work_mode} onChange={(e) => setForm({...form, work_mode: e.target.value as Mode})}>
                <option value="">Not specified</option>
                {WORK_MODE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            <Input label="Location" name="location" value={form.location} onChange={(e) => setForm({...form, location: e.target.value})} placeholder="e.g. Remote / Colombo" />
          </div>
          <div>
            <label htmlFor={descriptionId} className="block text-sm font-medium text-ink-muted mb-1.5">Description</label>
            <textarea id={descriptionId} name="description" className="block w-full border border-border rounded-lg px-3 py-2 min-h-[100px]" value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} />
          </div>
          <Input label="Eligibility" name="eligibility" value={form.eligibility} onChange={(e) => setForm({...form, eligibility: e.target.value})} placeholder="e.g. Students and early-career learners" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Required skills (comma-separated)" name="skills_required" value={form.skills_required} onChange={(e) => setForm({...form, skills_required: e.target.value})} placeholder="Python, SQL, Git" />
            <Input label="Preferred skills (comma-separated)" name="preferred_skills" value={form.preferred_skills} onChange={(e) => setForm({...form, preferred_skills: e.target.value})} placeholder="Docker, React" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Application URL (https://…)" name="application_url" type="url" autoComplete="url" value={form.application_url} onChange={(e) => setForm({...form, application_url: e.target.value})} placeholder="https://…" />
            <Input label="Application deadline" name="application_deadline" type="datetime-local" value={form.application_deadline} onChange={(e) => setForm({...form, application_deadline: e.target.value})} />
          </div>
          <div className="flex flex-wrap gap-6">
            <Toggle checked={form.is_published} onChange={(v) => setForm({ ...form, is_published: v })} label="Published" />
            <Toggle checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} label="Active (not archived)" />
          </div>
          {formError && <p role="alert" className="text-sm text-error bg-error-light border border-error/20 rounded-lg p-3">{formError}</p>}
          <div className="flex gap-2"><Button type="submit" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Update opportunity' : 'Create opportunity'}</Button>{editingId && <Button type="button" variant="secondary" onClick={reset}>Cancel</Button>}</div>
        </form>
      </Card>

      {error && <div role="alert" className="mb-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">{error}</div>}
      {loading ? <Loading>Loading opportunities…</Loading> : (
        <div className="space-y-3">
          {total > items.length && (
            <p role="note" className="text-xs text-muted mb-4">
              Showing the first {items.length} of {total} results. Refine or page through the list on the API if you need more.
            </p>
          )}
          {items.map((o) => {
            const expired = o.isExpired;
            return (
              <Card key={o.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
                  <div>
                    <div className="flex flex-wrap gap-2 items-center mb-1">
                      <h3 className="min-w-0 break-words font-semibold text-ink">{o.title}</h3>
                      <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{opportunityTypeLabel(o.opportunity_type)}</span>
                      {o.work_mode && <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{workModeLabel(o.work_mode)}</span>}
                      {o.is_published ? <span className="text-xs px-2 py-0.5 rounded bg-green-50 text-success">Published</span> : <span className="text-xs px-2 py-0.5 rounded bg-amber-50 text-warning">Draft</span>}
                      {!o.is_active && <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">Archived</span>}
                      {expired && <span className="text-xs px-2 py-0.5 rounded bg-red-50 text-error">Deadline passed</span>}
                    </div>
                    <p className="text-sm text-muted break-words">{o.company}{o.location ? ` - ${o.location}` : ''}{o.experience_level ? ` · ${experienceLevelLabel(o.experience_level)}` : ''}</p>
                    {o.eligibility && <p className="text-xs text-muted mt-1 break-words">Eligibility: {o.eligibility}</p>}
                    <p className="text-xs text-muted mt-1">Deadline: {o.application_deadline ? formatDateTime(o.application_deadline) : 'None'}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button variant="secondary" onClick={() => startEdit(o)} disabled={busyId === o.id}>Edit</Button>
                    <Button variant="secondary" loading={busyId === o.id && busyAction === 'publish'} disabled={busyId === o.id} onClick={() => void togglePublish(o)}>{o.is_published ? 'Unpublish' : 'Publish'}</Button>
                    <Button variant="secondary" loading={busyId === o.id && busyAction === 'archive'} disabled={busyId === o.id} onClick={() => setPendingConfirm({ kind: 'archive', opp: o })}>{o.is_active ? 'Archive' : 'Restore'}</Button>
                    <Button variant="danger" loading={busyId === o.id && busyAction === 'delete'} disabled={busyId === o.id} onClick={() => setPendingConfirm({ kind: 'delete', opp: o })}>Delete</Button>
                  </div>
                </div>
              </Card>
            );
          })}
          {items.length === 0 && <Card><EmptyState title="No opportunities yet" /></Card>}
        </div>
      )}

      <Dialog
        open={!!pendingConfirm}
        onClose={() => { if (!busyId) setPendingConfirm(null); }}
        title={
          pendingConfirm?.kind === 'delete'
            ? 'Delete opportunity permanently?'
            : pendingConfirm?.opp.is_active ? 'Archive opportunity?' : 'Restore opportunity?'
        }
        description={
          pendingConfirm?.kind === 'delete'
            ? `Delete "${pendingConfirm?.opp.title}" permanently. This cannot be undone.`
            : pendingConfirm?.opp.is_active
              ? `Archive "${pendingConfirm?.opp.title}"? It will no longer appear in public listings.`
              : `Restore "${pendingConfirm?.opp.title}"?`
        }
        confirmLabel={pendingConfirm?.kind === 'delete' ? undefined : pendingConfirm?.opp.is_active ? 'Archive' : 'Restore'}
        confirmVariant="primary"
        confirmLoading={pendingConfirm?.kind === 'archive' && !!busyId}
        confirmDisabled={!!busyId}
        onConfirm={pendingConfirm?.kind === 'delete' ? undefined : () => {
          const c = pendingConfirm;
          if (!c) return;
          void archiveOpportunity(c.opp);
        }}
      >
        {pendingConfirm?.kind === 'delete' ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">This action is permanent and cannot be undone.</p>
            <HoldToConfirmButton
              label="Hold to delete"
              pendingLabel="Deleting?"
              onConfirm={async () => {
                if (pendingConfirm) await removeOpportunity(pendingConfirm.opp);
              }}
              disabled={!!busyId}
            />
          </div>
        ) : (
          <p className="text-sm text-muted">Public visibility is updated immediately.</p>
        )}
      </Dialog>
    </div>
  );
};
