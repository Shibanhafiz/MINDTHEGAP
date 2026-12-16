import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader, SectionHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';
import { IconAssessments, IconGitHub, IconSkill, IconTarget } from '../components/ui/icons';
import { api } from '../lib/api';
import { errorMessage, formatDateTime } from '../lib/format';
import { useCountUp } from '../lib/motion';
import type { SkillSummary } from '../types/skills';
import type { AttemptHistory, AttemptHistoryItem } from '../types/assessments';
import type { GapAnalysisSummary } from '../types/gapAnalysis';
import type { RepositorySummary } from '../types/github';
import { useAuth } from '../hooks/useAuth';

interface DashboardData {
  skillSummary: SkillSummary;
  attempts: AttemptHistoryItem[];
  attemptsTotal: number;
  gapAnalyses: GapAnalysisSummary[];
  repositories: RepositorySummary[];
  unavailable?: {
    skills?: boolean;
    assessments?: boolean;
    attemptsTotal?: boolean;
    gap?: boolean;
    repositories?: boolean;
  };
}

const emptySummary: SkillSummary = {
  total: 0,
  beginner: 0,
  intermediate: 0,
  advanced: 0,
  by_category: {},
};

const StatCard = ({
  label,
  value,
  icon,
  tone = 'blue',
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  tone?: 'blue' | 'lavender' | 'mint' | 'peach';
}) => {
  const numeric = typeof value === 'number' ? value : null;
  const animated = useCountUp(numeric ?? 0);
  const display = numeric === null ? value : Math.round(animated);

  return (
    <Card className={`p-5 glass-${tone}`} material="glass">
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 rounded-lg bg-surface-secondary flex items-center justify-center shrink-0 text-accent">
          {icon}
        </div>
        <div>
          <p className="text-xs font-medium text-ink-muted">{label}</p>
          <p className="mt-1 text-2xl font-semibold text-ink tracking-tight tabular-nums">
            {display}
          </p>
        </div>
      </div>
    </Card>
  );
};

async function countSubmittedAttempts(firstPage: AttemptHistory): Promise<number> {
  let count = firstPage.items.filter((a) => a.status === 'submitted').length;
  let total = firstPage.total;
  let offset = firstPage.items.length;
  while (offset > 0 && offset < total) {
    const data = await api.get<AttemptHistory>(`/api/v1/assessments/attempts?limit=50&offset=${offset}`);
    count += data.items.filter((a) => a.status === 'submitted').length;
    if (data.items.length === 0) break;
    offset += data.items.length;
    total = data.total;
  }
  return count;
}

export const Dashboard = () => {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    const fetchDashboard = async () => {
      const [skillSummaryRes, attemptsRes, gapRes, reposRes] = await Promise.allSettled([
        api.get<SkillSummary>('/api/v1/skills/summary'),
        api.get<AttemptHistory>('/api/v1/assessments/attempts?limit=50'),
        api.get<GapAnalysisSummary[]>('/api/v1/gap-analysis'),
        api.get<RepositorySummary[]>('/api/v1/github/repositories'),
      ]);

      // Reuse the attempts page already fetched instead of re-requesting page 1.
      let submittedCountRes: PromiseSettledResult<number>;
      if (attemptsRes.status === 'fulfilled') {
        try {
          submittedCountRes = {
            status: 'fulfilled',
            value: await countSubmittedAttempts(attemptsRes.value),
          };
        } catch {
          submittedCountRes = { status: 'rejected', reason: new Error('Unable to count attempts.') };
        }
      } else {
        submittedCountRes = { status: 'rejected', reason: new Error('Attempts unavailable.') };
      }
      const results = [skillSummaryRes, attemptsRes, gapRes, reposRes, submittedCountRes];
      const rejected = results.filter((r) => r.status === 'rejected');
      if (rejected.length === results.length) {
        throw new Error('Unable to load dashboard.');
      }

      const submittedAttempts =
        attemptsRes.status === 'fulfilled'
          ? attemptsRes.value.items.filter((a) => a.status === 'submitted')
          : [];

      return {
        data: {
          skillSummary:
            skillSummaryRes.status === 'fulfilled' ? skillSummaryRes.value : emptySummary,
          attempts: submittedAttempts,
          attemptsTotal: submittedCountRes.status === 'fulfilled' ? submittedCountRes.value : 0,
          gapAnalyses: gapRes.status === 'fulfilled' ? gapRes.value : [],
          repositories: reposRes.status === 'fulfilled' ? reposRes.value : [],
          unavailable: {
            skills: skillSummaryRes.status === 'rejected',
            assessments: attemptsRes.status === 'rejected',
            attemptsTotal: submittedCountRes.status === 'rejected',
            gap: gapRes.status === 'rejected',
            repositories: reposRes.status === 'rejected',
          },
        },
        partialError:
          rejected.length > 0
            ? 'Some dashboard data could not be loaded. Sections that failed show “—”.'
            : '',
      };
    };

    fetchDashboard()
      .then(({ data, partialError }) => {
        if (!active) return;
        setData(data);
        if (partialError) setError(partialError);
      })
      .catch((err: unknown) => { if (active) setError(errorMessage(err, 'Unable to load dashboard.')); })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };  }, [reloadKey]);

    const firstName = user?.full_name?.split(' ')[0] || user?.email?.split('@')[0] || '';

  if (loading) {
    return (
      <div role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Loading dashboard…</span>
        <Skeleton height={40} width="40%" className="mb-4" />
        <Skeleton height={16} width="60%" className="mb-8" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
          <Skeleton height={100} /><Skeleton height={100} /><Skeleton height={100} /><Skeleton height={100} />
        </div>
      </div>
    );
  }

  const skillSummary = data?.skillSummary ?? emptySummary;
  const attempts = data?.attempts ?? [];
  const attemptsTotal = data?.attemptsTotal ?? attempts.length;
  const unavailable = data?.unavailable ?? {};
  const gapAnalyses = data?.gapAnalyses ?? [];
  const repositories = data?.repositories ?? [];


  const hasAnyData =
    (!unavailable.skills && skillSummary.total > 0) ||
    (!unavailable.assessments && attempts.length > 0) ||
    (!unavailable.gap && gapAnalyses.length > 0) ||
    (!unavailable.repositories && repositories.length > 0);

  return (
    <div className="content-reveal">
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome back${firstName ? `, ${firstName}` : ''}`}
        description="Track your skills, assessments, career gaps, and repository evidence in one place."
      />

      {error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm" role="alert">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            Retry
          </Button>
        </div>
      )}

      {/* Real stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
        <StatCard label="Skills tracked" value={unavailable.skills ? '—' : skillSummary.total} icon={<IconSkill size={18} />} tone="lavender" />
        <StatCard label="Assessments submitted" value={unavailable.attemptsTotal ? '—' : attemptsTotal ?? attempts.length} icon={<IconAssessments size={18} />} tone="mint" />
        <StatCard label="Gap analyses" value={unavailable.gap ? '—' : gapAnalyses.length} icon={<IconTarget size={18} />} tone="peach" />
        <StatCard label="GitHub repositories" value={unavailable.repositories ? '—' : repositories.length} icon={<IconGitHub size={18} />} tone="blue" />
      </div>

      {/* Skills breakdown */}
      {!unavailable.skills && skillSummary.total > 0 && (
        <Card className="p-5 mb-8 glass-mint" material="glass">
          <SectionHeader title="Skills summary" description="Proficiency across your tracked skills." />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2">
            <div>
              <p className="text-xs font-medium text-ink-muted">Beginner</p>
              <p className="mt-1 text-xl font-semibold text-ink tabular-nums">{skillSummary.beginner}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-muted">Intermediate</p>
              <p className="mt-1 text-xl font-semibold text-ink tabular-nums">{skillSummary.intermediate}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-muted">Advanced</p>
              <p className="mt-1 text-xl font-semibold text-ink tabular-nums">{skillSummary.advanced}</p>
            </div>
          </div>
        </Card>
      )}

      {!hasAnyData ? (
        <Card>
          <EmptyState
            title="No data yet"
            description="Start by adding a skill, taking an assessment, or analyzing a job description."
            action={
              <div className="flex gap-2 flex-wrap justify-center">
                <Button asChild>
                  <Link to="/assessments">Take an assessment</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link to="/career">Analyze a job description</Link>
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-8">
          {/* Recent assessments */}
          <Card className="p-5" material="glass">
            <SectionHeader
              title="Recent assessments"
              description="Your recent submitted assessments."
              action={<Link className="text-xs font-medium text-accent-hover" to="/assessments/history">View all</Link>}
            />
            {attempts.length === 0 ? (
              <p className="text-sm text-muted py-4">No submitted assessments yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {attempts.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-center justify-between py-3 gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{a.skill_name}</p>
                      <p className="text-xs text-muted mt-0.5">{a.difficulty} · {formatDateTime(a.submitted_at || a.started_at)}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-semibold text-ink tabular-nums">
                        {a.score_percentage != null ? `${Math.round(a.score_percentage)}%` : '—'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Career analyses + GitHub */}
          <Card className="p-5" material="glass">
            <SectionHeader
              title="Recent career analyses"
              description="Job descriptions you've analyzed."
              action={<Link className="text-xs font-medium text-accent-hover" to="/career">View all</Link>}
            />
            {gapAnalyses.length === 0 ? (
              <p className="text-sm text-muted py-4">No gap analyses yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {gapAnalyses.slice(0, 5).map((g) => (
                  <li key={g.id} className="flex items-center justify-between py-3 gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{g.title || 'Untitled job description'}</p>
                      <p className="text-xs text-muted mt-0.5">{formatDateTime(g.created_at)}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="matched">{g.matched_skill_count}</Badge>
                      <Badge variant="partial">{g.partial_skill_count}</Badge>
                      <Badge variant="missing">{g.missing_skill_count}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* Next steps */}
      <div className="mb-6">
        <SectionHeader title="Next steps" description="What to work on next." />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-5" material="glass">
            <h3 className="font-semibold text-ink mb-2">Build your profile</h3>
            <p className="text-sm text-muted mb-4">Add skills you've learned to strengthen your evidence.</p>
            <Button asChild variant="secondary" size="sm">
              <Link to="/skills">Go to Skills</Link>
            </Button>
          </Card>
          <Card className="p-5" material="glass">
            <h3 className="font-semibold text-ink mb-2">Find opportunities</h3>
            <p className="text-sm text-muted mb-4">Browse internships and entry-level roles.</p>
            <Button asChild variant="secondary" size="sm">
              <Link to="/opportunities">Browse opportunities</Link>
            </Button>
          </Card>
          <Card className="p-5" material="glass">
            <h3 className="font-semibold text-ink mb-2">Analyze a role</h3>
            <p className="text-sm text-muted mb-4">Paste a job description to see your skill match.</p>
            <Button asChild variant="secondary" size="sm">
              <Link to="/career">Analyze gap</Link>
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
};
