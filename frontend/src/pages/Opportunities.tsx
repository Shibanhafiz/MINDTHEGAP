import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { ExpandableSearch } from '../components/ui/ExpandableSearch';
import { IconChevronDown } from '../components/ui/icons';
import { Loading } from '../components/ui/Loading';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { Opportunity, OpportunityList } from '../types/opportunity';

type ListedOpportunity = Opportunity & { isExpired: boolean };

/** Human labels for API enum values (never show raw snake_case to users). */
const typeLabels: Record<string, string> = {
  internship: 'Internship',
  job: 'Job',
  entry_level: 'Entry level',
};

const experienceLabels: Record<string, string> = {
  entry: 'Entry',
  junior: 'Junior',
  mid: 'Mid',
  senior: 'Senior',
  any: 'Any',
};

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
  const [total, setTotal] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const load = useCallback(async (values: { q: string; type: string; location: string; experience: string }) => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams();
      if (values.q.trim()) params.set('q', values.q.trim());
      if (values.type) params.set('opportunity_type', values.type);
      if (values.location.trim()) params.set('location', values.location.trim());
      if (values.experience) params.set('experience_level', values.experience);
      const data = await api.get<OpportunityList>(`/api/v1/opportunities${params.toString() ? `?${params}` : ''}`);
      setTotal(data.total);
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
        setTotal(data.total);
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
    <div className="content-reveal">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">Opportunities</h1>
        <p className="text-sm text-muted mt-1">Browse internships and entry-level roles. Administrators curate these listings, so always verify the details on the external application page before applying.</p>
      </div>

      <Card className="mb-6 glass-blue" material="glass">
        <form className="grid gap-4 md:grid-cols-4" onSubmit={(e) => { e.preventDefault(); void load({ q, type, location, experience }); }}>
          <div className="min-w-0">
            <p className="block text-sm font-medium text-ink-muted mb-1.5">Search</p>
            <ExpandableSearch
              label="Search"
              name="q"
              value={q}
              onChange={setQ}
              onClear={() => setQ('')}
              placeholder="Title, company, skill"
            />
          </div>
          <div>
            <label htmlFor={typeFilterId} className="block text-sm font-medium text-ink-muted mb-1.5">Type</label>
            <select id={typeFilterId} name="opportunity_type" className="block w-full border border-border rounded-lg px-3 py-2 bg-white" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All types</option><option value="internship">Internship</option><option value="job">Job</option><option value="entry_level">Entry level</option>
            </select>
          </div>
          <Input label="Location" name="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Remote / Colombo" />
          <div>
            <label htmlFor={experienceFilterId} className="block text-sm font-medium text-ink-muted mb-1.5">Experience</label>
            <select id={experienceFilterId} name="experience_level" className="block w-full border border-border rounded-lg px-3 py-2 bg-white" value={experience} onChange={(e) => setExperience(e.target.value)}>
              <option value="">Any level</option><option value="entry">Entry</option><option value="junior">Junior</option><option value="mid">Mid</option><option value="senior">Senior</option><option value="any">Any</option>
            </select>
          </div>
          <div className="md:col-span-4"><Button type="submit" variant="secondary">Apply filters</Button></div>
        </form>
      </Card>

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void load({ q, type, location, experience })}>Retry</Button>
        </div>
      )}
      {loading ? <Loading>Loading opportunities…</Loading> : items.length === 0 ? (
        <Card><EmptyState title="No opportunities found" description="Try adjusting filters." /></Card>
      ) : (
        <div className="space-y-3">
          {items.map((o) => {
            const expired = o.isExpired;
            const expanded = expandedId === o.id;
            const detailsId = `opp-details-${o.id}`;
            return (
              <Card key={o.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap gap-2 items-center mb-1">
                      <h2 className="min-w-0 break-words font-semibold text-ink">{o.title}</h2>
                      <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{typeLabels[o.opportunity_type] ?? o.opportunity_type}</span>
                      {o.experience_level && <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{experienceLabels[o.experience_level] ?? o.experience_level}</span>}
                      {expired && <span className="text-xs px-2 py-0.5 rounded bg-red-50 text-error">Deadline passed</span>}
                    </div>
                    <p className="text-sm text-muted break-words">{o.company}{o.location ? ` - ${o.location}` : ''}</p>
                    <p className="text-xs text-muted mt-1">Deadline: {o.application_deadline ? formatDateTime(o.application_deadline) : 'No deadline listed'}</p>
                    {(o.skills_required?.length || 0) > 0 && <p className="text-xs text-muted mt-1 break-words">Skills: {(o.skills_required || []).join(', ')}</p>}

                    <div
                      id={detailsId}
                      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${expanded ? 'grid-rows-[1fr] opacity-100 mt-3' : 'grid-rows-[0fr] opacity-0'}`}
                      aria-hidden={!expanded}
                    >
                      <div className="overflow-hidden min-h-0">
                        <div className="rounded-lg border border-border/70 bg-surface-secondary/50 p-3 text-sm text-ink-muted">
                          {o.description ? (
                            <p className="whitespace-pre-wrap break-words">{o.description}</p>
                          ) : (
                            <p>No description provided.</p>
                          )}
                          {(o.preferred_skills?.length || 0) > 0 && (
                            <p className="mt-2 text-xs text-muted break-words"><span className="font-medium text-ink-muted">Preferred:</span> {(o.preferred_skills || []).join(', ')}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-start gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-expanded={expanded}
                      aria-controls={detailsId}
                      onClick={() => setExpandedId((cur) => (cur === o.id ? null : o.id))}
                    >
                      <span>{expanded ? 'Hide preview' : 'Quick preview'}</span>
                      <span className={`inline-flex transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true">
                        <IconChevronDown size={14} />
                      </span>
                    </Button>
                    <Button asChild variant="secondary"><Link to={`/opportunities/${o.id}`}>View details</Link></Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {!loading && total > items.length && (
        <p role="note" className="text-xs text-muted mt-4">
          Showing the first {items.length} of {total} opportunities. Refine your search to narrow the results.
        </p>
      )}
    </div>
  );
};
