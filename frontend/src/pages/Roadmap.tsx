import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Loading } from '../components/ui/Loading';
import { Toggle } from '../components/ui/Toggle';
import { api } from '../lib/api';
import { errorMessage, formatDateTime } from '../lib/format';
import type { GapAnalysisSummary } from '../types/gapAnalysis';
import type {
  RoadmapDetail,
  RoadmapItem,
  RoadmapList,
  RoadmapPriority,
  RoadmapSummary,
} from '../types/roadmap';
import { roadmapItemTypeLabel, roadmapPriorityLabel } from '../types/roadmap';

const priorityTone: Record<RoadmapPriority, string> = {
  high: 'bg-error-light text-error',
  medium: 'bg-warning-light text-warning',
  low: 'bg-surface-secondary text-ink-muted',
};

function toSummary(detail: RoadmapDetail): RoadmapSummary {
  return {
    id: detail.id,
    gap_analysis_id: detail.gap_analysis_id,
    title: detail.title,
    description: detail.description,
    job_title: detail.job_title,
    company: detail.company,
    created_at: detail.created_at,
    updated_at: detail.updated_at,
    total_items: detail.total_items,
    completed_items: detail.completed_items,
    progress_percentage: detail.progress_percentage,
  };
}

function analysisLabel(item: GapAnalysisSummary): string {
  const title = item.title?.trim() || 'Untitled job description';
  return item.company ? `${title} · ${item.company}` : title;
}

export const Roadmap = () => {
  const analysisSelectId = useId();
  const roadmapSelectId = useId();
  const [analyses, setAnalyses] = useState<GapAnalysisSummary[]>([]);
  const [roadmaps, setRoadmaps] = useState<RoadmapSummary[]>([]);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState('');
  const [selectedRoadmapId, setSelectedRoadmapId] = useState('');
  const [roadmap, setRoadmap] = useState<RoadmapDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [generating, setGenerating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [analysisList, roadmapList] = await Promise.all([
        api.get<GapAnalysisSummary[]>('/api/v1/gap-analysis?limit=50'),
        api.get<RoadmapList>('/api/v1/roadmaps'),
      ]);
      setAnalyses(analysisList);
      setRoadmaps(roadmapList.items);
      if (roadmapList.items.length > 0) {
        const first = roadmapList.items[0];
        setSelectedRoadmapId(first.id);
        setSelectedAnalysisId(first.gap_analysis_id ?? analysisList[0]?.id ?? '');
        try {
          const detail = await api.get<RoadmapDetail>(`/api/v1/roadmaps/${first.id}`);
          setRoadmap(detail);
        } catch (detailErr) {
          setRoadmap(null);
          setActionError(errorMessage(detailErr, 'Unable to load the selected roadmap.'));
        }
      } else {
        setRoadmap(null);
        setSelectedRoadmapId('');
        setSelectedAnalysisId(analysisList[0]?.id ?? '');
      }
    } catch (err) {
      setError(errorMessage(err, 'Unable to load your roadmaps.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const openRoadmap = async (id: string) => {
    if (!id || id === roadmap?.id) return;
    setSelectedRoadmapId(id);
    setSwitching(true);
    setActionError('');
    try {
      const detail = await api.get<RoadmapDetail>(`/api/v1/roadmaps/${id}`);
      setRoadmap(detail);
      if (
        detail.gap_analysis_id &&
        analyses.some((analysis) => analysis.id === detail.gap_analysis_id)
      ) {
        setSelectedAnalysisId(detail.gap_analysis_id);
      }
    } catch (err) {
      setActionError(errorMessage(err, 'Unable to load this roadmap.'));
    } finally {
      setSwitching(false);
    }
  };

  const generate = async () => {
    if (!selectedAnalysisId || generating) return;
    setGenerating(true);
    setActionError('');
    setAnnouncement('');
    try {
      const detail = await api.post<RoadmapDetail>('/api/v1/roadmaps', {
        gap_analysis_id: selectedAnalysisId,
      });
      setRoadmap(detail);
      setSelectedRoadmapId(detail.id);
      setRoadmaps((current) => {
        const summary = toSummary(detail);
        return current.some((item) => item.id === detail.id)
          ? current.map((item) => (item.id === detail.id ? summary : item))
          : [summary, ...current];
      });
      setAnnouncement(
        'Roadmap ready. Steps reflect your current skills, assessments, and GitHub evidence.',
      );
    } catch (err) {
      setActionError(errorMessage(err, 'Unable to generate a roadmap from this gap analysis.'));
    } finally {
      setGenerating(false);
    }
  };

  const refresh = async () => {
    if (!roadmap || refreshing) return;
    setRefreshing(true);
    setActionError('');
    setAnnouncement('');
    try {
      const detail = await api.post<RoadmapDetail>(`/api/v1/roadmaps/${roadmap.id}/refresh`);
      setRoadmap(detail);
      setRoadmaps((current) =>
        current.map((item) => (item.id === detail.id ? toSummary(detail) : item)),
      );
      setAnnouncement('Roadmap refreshed with your latest evidence.');
    } catch (err) {
      setActionError(errorMessage(err, 'Unable to refresh this roadmap.'));
    } finally {
      setRefreshing(false);
    }
  };

  const toggleItem = async (item: RoadmapItem) => {
    if (!roadmap || togglingId) return;
    setTogglingId(item.id);
    setActionError('');
    try {
      const updated = await api.patch<RoadmapItem>(`/api/v1/roadmap-items/${item.id}`, {
        is_completed: !item.is_completed,
      });
      const items = roadmap.items.map((entry) =>
        entry.id === updated.id ? updated : entry,
      );
      const completed = items.filter((entry) => entry.is_completed).length;
      const total = items.length;
      const next: RoadmapDetail = {
        ...roadmap,
        items,
        total_items: total,
        completed_items: completed,
        progress_percentage: total ? Math.round((completed / total) * 100) : 0,
      };
      setRoadmap(next);
      setRoadmaps((current) =>
        current.map((entry) => (entry.id === next.id ? toSummary(next) : entry)),
      );
    } catch (err) {
      setActionError(errorMessage(err, 'Unable to update this step.'));
    } finally {
      setTogglingId(null);
    }
  };

  const selectedAnalysis =
    analyses.find((analysis) => analysis.id === selectedAnalysisId) ?? null;
  const busy = generating || refreshing || switching || togglingId !== null;

  if (loading) {
    return <Loading>Loading your roadmap…</Loading>;
  }

  return (
    <div className="content-reveal">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">Learning roadmap</h1>
        <p className="text-sm text-muted mt-1 max-w-3xl">
          Turn one of your gap analyses into ordered, actionable steps. Recommendations are
          deterministic and rule-based: required gaps without evidence come first, then
          required gaps with partial evidence, then preferred gaps. Nothing is generated by
          an AI model, and refreshing reflects your own saved evidence only.
        </p>
      </div>

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void loadInitial()}>
            Retry
          </Button>
        </div>
      )}

      <p role="status" aria-live="polite" className={announcement ? 'mb-4 text-sm text-success bg-success-light border border-success/20 rounded-lg p-3' : 'sr-only'}>
        {announcement}
      </p>

      {actionError && (
        <div role="alert" className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{actionError}</span>
          {roadmap && !refreshing && (
            <Button variant="secondary" size="sm" onClick={() => void refresh()}>
              Retry refresh
            </Button>
          )}
        </div>
      )}

      <Card className="mb-6 glass-blue" material="glass">
        <h2 className="text-lg font-semibold text-ink">Build from a gap analysis</h2>
        {analyses.length === 0 ? (
          <div className="mt-3">
            <p className="text-sm text-muted">
              No gap analyses yet. Analyze a job or internship description first; your roadmap
              steps are derived from the skills listed in that analysis.
            </p>
            <Button asChild variant="secondary" className="mt-4">
              <Link to="/career">Go to career gap analysis</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
              <div>
                <label htmlFor={analysisSelectId} className="block text-sm font-medium text-ink-muted mb-1.5">
                  Gap analysis
                </label>
                <select
                  id={analysisSelectId}
                  className="block w-full border border-border rounded-lg px-3 py-2 bg-white text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent"
                  value={selectedAnalysisId}
                  onChange={(event) => setSelectedAnalysisId(event.target.value)}
                  disabled={generating || refreshing}
                >
                  {analyses.map((analysis) => (
                    <option key={analysis.id} value={analysis.id}>
                      {analysisLabel(analysis)}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                type="button"
                onClick={() => void generate()}
                loading={generating}
                disabled={!selectedAnalysisId || generating || refreshing || switching}
              >
                {generating ? 'Generating…' : 'Generate roadmap'}
              </Button>
            </div>
            {selectedAnalysis && (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                <span>Analyzed: {formatDateTime(selectedAnalysis.created_at)}</span>
                <span>Required: {selectedAnalysis.required_skill_count}</span>
                <span>Preferred: {selectedAnalysis.preferred_skill_count}</span>
                <span>Matched: {selectedAnalysis.matched_skill_count}</span>
                <span>Partial: {selectedAnalysis.partial_skill_count}</span>
                <span>Missing: {selectedAnalysis.missing_skill_count}</span>
                <Link to={`/career/${selectedAnalysis.id}`} className="text-accent hover:underline">
                  View full gap analysis
                </Link>
              </div>
            )}
            <p className="text-xs text-muted mt-3">
              Generating for a gap analysis you already used refreshes that roadmap in place
              instead of creating a duplicate. Completed steps are preserved as history if an
              assessment later closes that gap.
            </p>
          </>
        )}
      </Card>

      {roadmaps.length === 0 ? (
        <Card>
          <EmptyState
            title="No roadmap yet"
            description={
              analyses.length === 0
                ? 'Complete a gap analysis first, then generate your personalized learning roadmap from it.'
                : 'Choose a gap analysis above and select Generate roadmap to create your personalized learning plan.'
            }
            action={
              analyses.length === 0 ? (
                <Button asChild variant="secondary">
                  <Link to="/career">Go to career gap analysis</Link>
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          {roadmaps.length > 1 && (
            <Card className="mb-6">
              <label htmlFor={roadmapSelectId} className="block text-sm font-medium text-ink-muted mb-1.5">
                Saved roadmaps
              </label>
              <select
                id={roadmapSelectId}
                className="block w-full border border-border rounded-lg px-3 py-2 bg-white text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent"
                value={selectedRoadmapId}
                onChange={(event) => void openRoadmap(event.target.value)}
                disabled={switching || busy}
              >
                {roadmaps.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                    {item.total_items > 0 ? ` · ${item.progress_percentage}% complete` : ' · no open gaps'}
                  </option>
                ))}
              </select>
            </Card>
          )}

          {roadmap && (
            <>
              <Card className="mb-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="text-xl font-semibold text-ink break-words">{roadmap.title}</h2>
                    {(roadmap.job_title || roadmap.company) && (
                      <p className="text-sm text-muted mt-1 break-words">
                        {[roadmap.job_title, roadmap.company].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {roadmap.description && (
                      <p className="text-sm text-muted mt-2 max-w-3xl">{roadmap.description}</p>
                    )}
                    <p className="text-xs text-muted mt-2">
                      Last updated {formatDateTime(roadmap.updated_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void refresh()}
                      loading={refreshing}
                      disabled={refreshing || generating || switching || togglingId !== null}
                    >
                      {refreshing ? 'Refreshing…' : 'Refresh with latest evidence'}
                    </Button>
                  </div>
                </div>

                {roadmap.gap_analysis_id === null && (
                  <p className="mt-4 text-xs text-warning bg-warning-light border border-warning/20 rounded-lg p-3">
                    The gap analysis for this roadmap was deleted, so it can no longer be
                    refreshed. Generate a new roadmap from a current gap analysis above.
                  </p>
                )}

                <div className="mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-ink">Progress</span>
                    <span className="text-muted tabular-nums">
                      {roadmap.completed_items} of {roadmap.total_items} step
                      {roadmap.total_items === 1 ? '' : 's'} complete ·{' '}
                      {roadmap.progress_percentage}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Roadmap progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={roadmap.progress_percentage}
                    className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-tertiary"
                  >
                    <div
                      className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out motion-reduce:transition-none"
                      style={{ width: `${roadmap.progress_percentage}%` }}
                    />
                  </div>
                </div>
              </Card>

              {roadmap.items.length === 0 ? (
                <Card>
                  <EmptyState
                    title="No open gaps for this role"
                    description="Every required and preferred skill in this gap analysis already has assessment evidence. If you add new evidence, refresh the roadmap to check again."
                  />
                </Card>
              ) : (
                <ol className="space-y-4">
                  {roadmap.items.map((item, index) => {
                    const showMilestone =
                      index === 0 || roadmap.items[index - 1].milestone !== item.milestone;
                    const pending = togglingId === item.id;
                    return (
                      <li key={item.id}>
                        {showMilestone && (
                          <h3 className="text-sm font-semibold text-ink-muted uppercase tracking-wide mb-2 mt-4 first:mt-0">
                            {item.milestone}
                          </h3>
                        )}
                        <Card>
                          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-light text-xs font-semibold text-accent-hover tabular-nums">
                                  {item.order_index}
                                </span>
                                <h4 className="font-semibold text-ink break-words">{item.title}</h4>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 mb-2">
                                <span className="text-xs px-2 py-0.5 rounded bg-accent-light text-accent-hover">
                                  {roadmapItemTypeLabel[item.type] ?? item.type}
                                </span>
                                <span className={`text-xs px-2 py-0.5 rounded ${priorityTone[item.priority] ?? priorityTone.medium}`}>
                                  {roadmapPriorityLabel[item.priority] ?? item.priority}
                                </span>
                                {item.requirement_type && (
                                  <span className="text-xs px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">
                                    {item.requirement_type === 'required' ? 'Required skill' : 'Preferred skill'}
                                  </span>
                                )}
                                {item.skill_name && (
                                  <span className="text-xs text-muted">Skill: {item.skill_name}</span>
                                )}
                              </div>
                              {item.why_it_matters && (
                                <p className="text-sm text-ink-muted break-words">{item.why_it_matters}</p>
                              )}
                              {item.description && (
                                <p className="text-xs text-muted mt-1.5 break-words">{item.description}</p>
                              )}
                              {item.recommended_action && (
                                <div className="mt-2 text-sm text-ink-muted">
                                  <span className="font-medium text-ink-muted">Next action: </span>
                                  <span className="break-words">{item.recommended_action}</span>
                                </div>
                              )}
                              <div className="mt-3 flex flex-wrap gap-3 text-xs font-medium">
                                {item.type === 'verification' && item.skill_id && (
                                  <Link
                                    to={`/assessments/${item.skill_id}`}
                                    className="text-accent hover:underline"
                                  >
                                    Take the {item.skill_name || 'skill'} assessment
                                  </Link>
                                )}
                                {item.type !== 'verification' && item.skill_name && (
                                  <Link to="/skills" className="text-accent hover:underline">
                                    Already know it? Add or update it in My Skills
                                  </Link>
                                )}
                              </div>
                            </div>
                            <div className="shrink-0">
                              <Toggle
                                checked={item.is_completed}
                                onChange={() => void toggleItem(item)}
                                label={item.is_completed ? 'Completed' : 'Mark complete'}
                                disabled={pending || togglingId !== null || refreshing}
                              />
                            </div>
                          </div>
                        </Card>
                      </li>
                    );
                  })}
                </ol>
              )}

              <p className="text-xs text-muted mt-6">
                Passing an assessment marks that skill assessment-verified in My Skills. Refresh
                this roadmap afterwards to update its steps. Completed steps stay visible as
                history when their gap closes. Steps link only to pages inside Mind the Gap AI;
                no external courses or applications are invented.
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
};
