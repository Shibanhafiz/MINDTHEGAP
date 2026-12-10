import { useEffect, useId, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Loading } from '../../components/ui/Loading';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { Opportunity, OpportunityList } from '../../types/opportunity';

type AdminOpportunity = Opportunity & { isExpired: boolean };

function withExpiry(o: Opportunity): AdminOpportunity {
  return {
    ...o,
    isExpired: o.application_deadline ? new Date(o.application_deadline).getTime() < Date.now() : false,
  };
}

type OppType = 'internship' | 'job' | 'entry_level';
type Exp = '' | 'entry' | 'junior' | 'mid' | 'senior' | 'any';
const empty = { title: '', company: '', description: '', opportunity_type: 'internship' as OppType, experience_level: '' as Exp, location: '', skills_required: '', preferred_skills: '', application_url: '', application_deadline: '', is_published: false, is_active: true };

function toList(v: string): string[] { return v.split(',').map(s => s.trim()).filter(Boolean); }
function fromList(v: string[] | null): string { return (v || []).join(', '); }

export const AdminOpportunities = () => {
  const typeId = useId();
  const experienceId = useId();
  const descriptionId = useId();
  const [items, setItems] = useState<AdminOpportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);

  useEffect(() => {
    let active = true;
    api.get<OpportunityList>('/api/v1/opportunities/admin?limit=100&include_inactive=true')
      .then((data) => {
        if (!active) return;
        setItems(data.items.map(withExpiry));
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
    setForm({ title: o.title, company: o.company, description: o.description || '', opportunity_type: o.opportunity_type, experience_level: (o.experience_level || '') as Exp, location: o.location || '', skills_required: fromList(o.skills_required), preferred_skills: fromList(o.preferred_skills), application_url: o.application_url || '', application_deadline: o.application_deadline ? o.application_deadline.slice(0,16) : '', is_published: o.is_published, is_active: o.is_active });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setFormError('');
    if (form.title.trim().length < 3 || form.company.trim().length < 2) { setFormError('Title and company are required.'); return; }
    const payload: Record<string, unknown> = {
      title: form.title.trim(), company: form.company.trim(), description: form.description.trim() || null,
      opportunity_type: form.opportunity_type, experience_level: form.experience_level || null,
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
        setItems((cur) => [withExpiry(created), ...cur]);
      }
      reset();
    } catch (err) { setFormError(err instanceof ApiError ? err.message : 'Unable to save opportunity.'); }
    finally { setSaving(false); }
  };

  const togglePublish = async (o: Opportunity) => {
    try { const updated = await api.patch<Opportunity>(`/api/v1/opportunities/${o.id}`, { is_published: !o.is_published }); setItems(cur => cur.map(x => x.id===updated.id?withExpiry(updated):x)); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to update opportunity.'); }
  };
  const archive = async (o: Opportunity) => {
    if (!window.confirm(`${o.is_active ? 'Archive' : 'Restore'} "${o.title}"?`)) return;
    try { const updated = await api.patch<Opportunity>(`/api/v1/opportunities/${o.id}`, { is_active: !o.is_active, is_published: o.is_active ? false : o.is_published }); setItems(cur => cur.map(x => x.id===updated.id?withExpiry(updated):x)); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to update opportunity.'); }
  };
  const remove = async (o: Opportunity) => {
    if (!window.confirm(`Delete "${o.title}" permanently? This cannot be undone.`)) return;
    try { await api.delete(`/api/v1/opportunities/${o.id}`); setItems(cur => cur.filter(x => x.id !== o.id)); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to delete opportunity.'); }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Manage opportunities</h1>
        <p className="text-sm text-slate-600 mt-1">Create and manage internships/jobs. Only mark real listings as real; demo content should be clearly labeled in description.</p>
      </div>

      <Card className="mb-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">{editingId ? 'Edit opportunity' : 'Create opportunity'}</h2>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Title" value={form.title} onChange={(e) => setForm({...form, title: e.target.value})} />
            <Input label="Company" value={form.company} onChange={(e) => setForm({...form, company: e.target.value})} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor={typeId} className="block text-sm font-medium text-slate-700 mb-1.5">Type</label>
              <select id={typeId} className="block w-full border border-slate-300 rounded-md px-3 py-2 bg-white" value={form.opportunity_type} onChange={(e) => setForm({...form, opportunity_type: e.target.value as OppType})}>
                <option value="internship">Internship</option><option value="job">Job</option><option value="entry_level">Entry level</option>
              </select>
            </div>
            <div>
              <label htmlFor={experienceId} className="block text-sm font-medium text-slate-700 mb-1.5">Experience level</label>
              <select id={experienceId} className="block w-full border border-slate-300 rounded-md px-3 py-2 bg-white" value={form.experience_level} onChange={(e) => setForm({...form, experience_level: e.target.value as Exp})}>
                <option value="">Not specified</option><option value="entry">Entry</option><option value="junior">Junior</option><option value="mid">Mid</option><option value="senior">Senior</option><option value="any">Any</option>
              </select>
            </div>
            <Input label="Location" value={form.location} onChange={(e) => setForm({...form, location: e.target.value})} placeholder="e.g. Remote / Colombo" />
          </div>
          <div>
            <label htmlFor={descriptionId} className="block text-sm font-medium text-slate-700 mb-1.5">Description</label>
            <textarea id={descriptionId} className="block w-full border border-slate-300 rounded-md px-3 py-2 min-h-[100px]" value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Required skills (comma-separated)" value={form.skills_required} onChange={(e) => setForm({...form, skills_required: e.target.value})} placeholder="Python, SQL, Git" />
            <Input label="Preferred skills (comma-separated)" value={form.preferred_skills} onChange={(e) => setForm({...form, preferred_skills: e.target.value})} placeholder="Docker, React" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Application URL (https://...)" value={form.application_url} onChange={(e) => setForm({...form, application_url: e.target.value})} placeholder="https://..." />
            <Input label="Application deadline" type="datetime-local" value={form.application_deadline} onChange={(e) => setForm({...form, application_deadline: e.target.value})} />
          </div>
          <div className="flex gap-6">
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.is_published} onChange={(e) => setForm({...form, is_published: e.target.checked})} /> Published</label>
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({...form, is_active: e.target.checked})} /> Active (not archived)</label>
          </div>
          {formError && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-md p-3">{formError}</p>}
          <div className="flex gap-2"><Button type="submit" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update opportunity' : 'Create opportunity'}</Button>{editingId && <Button type="button" variant="secondary" onClick={reset}>Cancel</Button>}</div>
        </form>
      </Card>

      {error && <div className="mb-4 bg-red-50 border border-red-100 text-red-800 rounded-md p-4 text-sm">{error}</div>}
      {loading ? <Loading>Loading opportunities...</Loading> : (
        <div className="space-y-3">
          {items.map((o) => {
            const expired = o.isExpired;
            return (
              <Card key={o.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
                  <div>
                    <div className="flex flex-wrap gap-2 items-center mb-1">
                      <h3 className="font-semibold text-slate-900">{o.title}</h3>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">{o.opportunity_type}</span>
                      {o.is_published ? <span className="text-xs px-2 py-0.5 rounded bg-green-50 text-green-700">Published</span> : <span className="text-xs px-2 py-0.5 rounded bg-amber-50 text-amber-700">Draft</span>}
                      {!o.is_active && <span className="text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-700">Archived</span>}
                      {expired && <span className="text-xs px-2 py-0.5 rounded bg-red-50 text-red-700">Deadline passed</span>}
                    </div>
                    <p className="text-sm text-slate-600">{o.company}{o.location ? ` - ${o.location}` : ''}</p>
                    <p className="text-xs text-slate-500 mt-1">Deadline: {o.application_deadline ? formatDateTime(o.application_deadline) : 'None'}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button variant="secondary" onClick={() => startEdit(o)}>Edit</Button>
                    <Button variant="secondary" onClick={() => void togglePublish(o)}>{o.is_published ? 'Unpublish' : 'Publish'}</Button>
                    <Button variant="secondary" onClick={() => void archive(o)}>{o.is_active ? 'Archive' : 'Restore'}</Button>
                    <Button variant="danger" onClick={() => void remove(o)}>Delete</Button>
                  </div>
                </div>
              </Card>
            );
          })}
          {items.length === 0 && <Card><p className="text-sm text-slate-500">No opportunities yet.</p></Card>}
        </div>
      )}
    </div>
  );
};
