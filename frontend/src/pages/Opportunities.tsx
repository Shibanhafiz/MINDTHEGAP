import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Loading } from '../components/ui/Loading';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { Opportunity, OpportunityList } from '../types/opportunity';

type ListedOpportunity = Opportunity & { isExpired: boolean };

export const Opportunities = () => {
  const typeFilterId = useId();
  const experienceFilterId = useId();
  const [items, setItems] = useState<ListedOpportunity[]>([]);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [location, setLocation] = useState('');
  const [experience, setExperience] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async (values: { q: string; type: string; location: string; experience: string }) => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams();
      if (values.q.trim()) params.set('q', values.q.trim());
      if (values.type) params.set('opportunity_type', values.type);
      if (values.location.trim()) params.set('location', values.location.trim());
      if (values.experience) params.set('experience_level', values.experience);
      const data = await api.get<OpportunityList>(`/api/v1/opportunities${params.toString() ? `?${params}` : ''}`);
      setItems(data.items.map((o) => ({
        ...o,
        isExpired: o.application_deadline ? new Date(o.application_deadline).getTime() < Date.now() : false,
      })));
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to load opportunities.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    api.get<OpportunityList>('/api/v1/opportunities')
      .then((data) => {
        if (!active) return;
        setItems(data.items.map((o) => ({
          ...o,
          isExpired: o.application_deadline ? new Date(o.application_deadline).getTime() < Date.now() : false,
        })));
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

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Opportunities</h1>
        <p className="text-sm text-slate-600 mt-1">Browse internships and entry-level roles. Listings are managed by administrators; always verify details on the external application page.</p>
      </div>

      <Card className="mb-6">
        <form className="grid gap-4 md:grid-cols-4" onSubmit={(e) => { e.preventDefault(); void load({ q, type, location, experience }); }}>
          <Input label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, company, skill..." />
          <div>
            <label htmlFor={typeFilterId} className="block text-sm font-medium text-slate-700 mb-1.5">Type</label>
            <select id={typeFilterId} className="block w-full border border-slate-300 rounded-md px-3 py-2 bg-white" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All types</option><option value="internship">Internship</option><option value="job">Job</option><option value="entry_level">Entry level</option>
            </select>
          </div>
          <Input label="Location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Any location" />
          <div>
            <label htmlFor={experienceFilterId} className="block text-sm font-medium text-slate-700 mb-1.5">Experience</label>
            <select id={experienceFilterId} className="block w-full border border-slate-300 rounded-md px-3 py-2 bg-white" value={experience} onChange={(e) => setExperience(e.target.value)}>
              <option value="">Any level</option><option value="entry">Entry</option><option value="junior">Junior</option><option value="mid">Mid</option><option value="senior">Senior</option><option value="any">Any</option>
            </select>
          </div>
          <div className="md:col-span-4"><Button type="submit" variant="secondary">Apply filters</Button></div>
        </form>
      </Card>

      {error && <div className="mb-4 bg-red-50 border border-red-100 text-red-800 rounded-md p-4 text-sm">{error}</div>}
      {loading ? <Loading>Loading opportunities...</Loading> : items.length === 0 ? (
        <Card><p className="text-sm text-slate-500">No opportunities found. Try adjusting filters.</p></Card>
      ) : (
        <div className="space-y-3">
          {items.map((o) => {
            const expired = o.isExpired;
            return (
              <Card key={o.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
                  <div>
                    <div className="flex flex-wrap gap-2 items-center mb-1">
                      <h2 className="font-semibold text-slate-900">{o.title}</h2>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">{o.opportunity_type}</span>
                      {o.experience_level && <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">{o.experience_level}</span>}
                      {expired && <span className="text-xs px-2 py-0.5 rounded bg-red-50 text-red-700">Deadline passed</span>}
                    </div>
                    <p className="text-sm text-slate-600">{o.company}{o.location ? ` - ${o.location}` : ''}</p>
                    <p className="text-xs text-slate-500 mt-1">Deadline: {o.application_deadline ? formatDateTime(o.application_deadline) : 'No deadline listed'}</p>
                    {(o.skills_required?.length || 0) > 0 && <p className="text-xs text-slate-500 mt-1">Skills: {(o.skills_required || []).join(', ')}</p>}
                  </div>
                  <div className="shrink-0"><Button asChild variant="secondary"><Link to={`/opportunities/${o.id}`}>View details</Link></Button></div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
