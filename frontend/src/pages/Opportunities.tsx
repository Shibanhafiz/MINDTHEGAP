import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { ExpandableSearch } from '../components/ui/ExpandableSearch';
import { IconChevronDown } from '../components/ui/icons';
import { Loading } from '../components/ui/Loading';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import {
  EXPERIENCE_LEVEL_OPTIONS,
  OPPORTUNITY_TYPE_OPTIONS,
  WORK_MODE_OPTIONS,
  evidenceKindLabel,
  experienceLevelLabel,
  opportunityTypeLabel,
  relevanceLevelLabel,
  workModeLabel,
} from '../types/opportunity';
import type {
  EvidenceKind,
  Opportunity,
  OpportunityList,
  RelevanceLevel,
} from '../types/opportunity';

type ListedOpportunity = Opportunity & { isExpired: boolean };

const relevanceVariant: Record<RelevanceLevel, 'strong' | 'moderate' | 'limited' | 'neutral'> = {
  strong: 'strong',
  moderate: 'moderate',
  limited: 'limited',
  unscored: 'neutral',
};

interface Filters {
  q: string;
  type: string;
  location: string;
  experience: string;
  workMode: string;
  sort: 'newest' | 'relevance';
}

function buildQuery(values: Filters): string {
  const params = new URLSearchParams();
  if (values.q.trim()) params.set('q', values.q.trim());
  if (values.type) params.set('opportunity_type', values.type);
  if (values.location.trim()) params.set('location', values.location.trim());
  if (values.experience) params.set('experience_level', values.experience);
  if (values.workMode) params.set('work_mode', values.workMode);
  if (values.sort === 'relevance') params.set('sort', 'relevance');
  const query = params.toString();
  return query ? `?${query}` : '';
}

function hasActiveFilters(values: Filters): boolean {
  return Boolean(
    values.q.trim() || values.type || values.location.trim() || values.experience || values.workMode,
  );
}

function toListed(o: Opportunity): ListedOpportunity {
  return {
    ...o,
    isExpired: o.application_deadline ? new Date(o.application_deadline).getTime() < Date.now() : false,
  };
}

export const Opportunities = () => {
  const typeFilterId = useId();
  const experienceFilterId = useId();
  const workModeFilterId = useId();
  const sortFilterId = useId();
  const [items, setItems] = useState<ListedOpportunity[]>([]);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [location, setLocation] = useState('');
  const [experience, setExperience] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [sort, setSort] = useState<'newest' | 'relevance'>('newest');
  const [appliedFilters, setAppliedFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [total, setTotal] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const load = useCallback(async (values: Filters) => {
    setLoading(true); setError('');
    try {
      const data = await api.get<OpportunityList>(`/api/v1/opportunities${buildQuery(values)}`);
      setTotal(data.total);
      setItems(data.items.map(toListed));
      setAppliedFilters(hasActiveFilters(values));
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to load opportunities.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    api.get<OpportunityList>('/api/v1/opportunities')
      .then((data) => {
        if (!active) return;
        setTotal(data.total);
        setItems(data.items.map(toListed));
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

  const currentFilters: Filters = { q, type, location, experience, workMode, sort };

  const clearFilters = () => {
    setQ('');
    setType('');
    setLocation('');
    setExperience('');
    setWorkMode('');
    setSort('newest');
    void load({ q: '', type: '', location: '', experience: '', workMode: '', sort: 'newest' });
  };

  return (
    <div className="content-reveal">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">Opportunities</h1>
        <p className="text-sm text-muted mt-1">
          Browse internships, jobs, entry-level roles, student programs, hackathons,
          competitions, and training listings. Each listing is checked against your own
          evidence, keeping assessment-verified, self-declared, and GitHub-detected skills
          separate. Administrators curate these listings, so always verify details on the
          external application page before applying.
        </p>
      </div>

      <Card className="mb-6 glass-blue" material="glass">
        <form
          className="grid gap-4 md:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            void load(currentFilters);
          }}
        >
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
              <option value="">All types</option>
              {OPPORTUNITY_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <Input label="Location" name="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Remote / Colombo" />
          <div>
            <label htmlFor={experienceFilterId} className="block text-sm font-medium text-ink-muted mb-1.5">Experience</label>
            <select id={experienceFilterId} name="experience_level" className="block w-full border border-border rounded-lg px-3 py-2 bg-white" value={experience} onChange={(e) => setExperience(e.target.value)}>
              <option value="">Any level</option>
              {EXPERIENCE_LEVEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={workModeFilterId} className="block text-sm font-medium text-ink-muted mb-1.5">Work mode</label>
            <select id={workModeFilterId} name="work_mode" className="block w-full border border-border rounded-lg px-3 py-2 bg-white" value={workMode} onChange={(e) => setWorkMode(e.target.value)}>
              <option value="">Any mode</option>
              {WORK_MODE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={sortFilterId} className="block text-sm font-medium text-ink-muted mb-1.5">Sort by</label>
            <select id={sortFilterId} name="sort" className="block w-full border border-border rounded-lg px-3 py-2 bg-white" value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'relevance')}>
              <option value="newest">Newest first</option>
              <option value="relevance">Best match to my skills</option>
            </select>
          </div>
          <div className="md:col-span-4 flex flex-wrap items-center gap-3">
            <Button type="submit" variant="secondary">Apply filters</Button>
            {(appliedFilters || workMode || sort !== 'newest') && (
              <Button type="button" variant="ghost" onClick={clearFilters}>Clear filters</Button>
            )}
            <span className="text-xs text-muted">
              Matching uses only your own evidence. GitHub detection never counts as assessment verification.
            </span>
          </div>
        </form>
      </Card>

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void load(currentFilters)}>Retry</Button>
        </div>
      )}
      {loading ? <Loading>Loading opportunities…</Loading> : items.length === 0 ? (
        <Card>
          {appliedFilters ? (
            <EmptyState
              title="No opportunities match your filters"
              description="Try broadening your search or clearing filters. Your current filters returned no published listings."
              action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
            />
          ) : (
            <EmptyState
              title="No published opportunities yet"
              description="No curated listings are published right now. Check back later — new internships, jobs, programs, and competitions appear here once an administrator publishes them. Nothing is auto-generated or seeded."
              action={<Button asChild variant="secondary"><Link to="/skills">Review your skills</Link></Button>}
            />
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((o) => {
            const expired = o.isExpired;
            const expanded = expandedId === o.id;
            const detailsId = `opp-details-${o.id}`;
            const relevance = o.relevance;
            return (
              <Card key={o.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap gap-2 items-center mb-1">
                      <h2 className="min-w-0 break-words font-semibold text-ink">{o.title}</h2>
                      <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{opportunityTypeLabel(o.opportunity_type)}</span>
                      {o.experience_level && <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{experienceLevelLabel(o.experience_level)}</span>}
                      {o.work_mode && <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{workModeLabel(o.work_mode)}</span>}
                      {expired && <span className="text-xs px-2 py-0.5 rounded bg-red-50 text-error">Deadline passed</span>}
                    </div>
                    <p className="text-sm text-muted break-words">{o.company}{o.location ? ` - ${o.location}` : ''}</p>
                    <p className="text-xs text-muted mt-1">Deadline: {o.application_deadline ? formatDateTime(o.application_deadline) : 'No deadline listed'}</p>
                    {(o.skills_required?.length || 0) > 0 && <p className="text-xs text-muted mt-1 break-words">Skills: {(o.skills_required || []).join(', ')}</p>}

                    {relevance && (
                      <div className="mt-3 rounded-lg border border-border/70 bg-surface-secondary/50 p-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={relevanceVariant[relevance.level]}>
                            {relevanceLevelLabel[relevance.level]}
                          </Badge>
                          {relevance.match_score != null && (
                            <span className="font-semibold text-ink tabular-nums">
                              {relevance.match_score}% required-skill match
                            </span>
                          )}
                        </div>
                        <p className="text-ink-muted mt-1.5">{relevance.summary}</p>
                        {relevance.matched_required.length > 0 && (
                          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Matched required skills">
                            {relevance.matched_required.map((match) => (
                              <li key={match.skill_name} className="rounded bg-surface-tertiary px-2 py-0.5 text-ink">
                                <span className="font-medium">{match.skill_name}</span>
                                {' · '}
                                {match.evidence.map((kind: EvidenceKind) => evidenceKindLabel[kind]).join(', ')}
                              </li>
                            ))}
                          </ul>
                        )}
                        {relevance.missing_required.length > 0 && (
                          <p className="text-muted mt-1.5 break-words">
                            <span className="font-medium text-ink-muted">No evidence yet:</span>{' '}
                            {relevance.missing_required.join(', ')}
                          </p>
                        )}
                      </div>
                    )}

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
                          {o.eligibility && (
                            <p className="mt-2 text-xs text-muted break-words"><span className="font-medium text-ink-muted">Eligibility:</span> {o.eligibility}</p>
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
