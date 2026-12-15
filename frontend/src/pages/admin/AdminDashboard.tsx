import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { PageHeader, SectionHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';
import { ApiError, api } from '../../lib/api';
import type { AdminStats } from '../../types/admin';

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card className="p-5 glass-lavender" material="glass">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-ink tracking-tight tabular-nums">{value}</p>
    </Card>
  );
}

export const AdminDashboard = () => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        setStats(await api.get<AdminStats>('/api/v1/admin/stats'));
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to load admin stats.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  if (loading) {
    return (
      <div>
        <Skeleton height={40} width="40%" className="mb-4" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 mb-8 mt-6">
          <Skeleton height={100} /><Skeleton height={100} /><Skeleton height={100} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Administration"
        description="Platform overview and management tools. All data shown comes from live records."
      />

      {error && (
        <div className="mb-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm" role="alert">
          {error}
        </div>
      )}

      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 mb-8">
          <Stat label="Total users" value={stats.total_users} />
          <Stat label="Active users" value={stats.active_users} />
          <Stat label="Disabled users" value={stats.disabled_users} />
          <Stat label="Skills in catalogue" value={stats.total_skills} />
          <Stat label="Assessments submitted" value={stats.total_assessments_taken} />
          <Stat label="Gap analyses" value={stats.total_gap_analyses} />
          <Stat label="Opportunities" value={stats.total_opportunities} />
          <Stat label="Published opportunities" value={stats.published_opportunities} />
          <Stat label="Open reports" value={stats.open_reports} />
        </div>
      )}

      <div className="mb-4">
        <SectionHeader title="Management" description="Everything you can manage across the platform." />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5" material="glass">
          <h3 className="font-semibold text-ink">User management</h3>
          <p className="text-sm text-muted mt-1 mb-4">Review accounts and disable/reactivate access when needed.</p>
          <Button asChild variant="secondary" size="sm">
            <Link to="/admin/users">Manage users</Link>
          </Button>
        </Card>
        <Card className="p-5" material="glass">
          <h3 className="font-semibold text-ink">Assessment question bank</h3>
          <p className="text-sm text-muted mt-1 mb-4">Create and maintain assessment questions and options.</p>
          <Button asChild variant="secondary" size="sm">
            <Link to="/admin/questions">Manage questions</Link>
          </Button>
        </Card>
        <Card className="p-5" material="glass">
          <h3 className="font-semibold text-ink">Opportunities</h3>
          <p className="text-sm text-muted mt-1 mb-4">Publish internships/jobs and keep listings accurate.</p>
          <Button asChild variant="secondary" size="sm">
            <Link to="/admin/opportunities">Manage opportunities</Link>
          </Button>
        </Card>
        <Card className="p-5" material="glass">
          <h3 className="font-semibold text-ink">Reports</h3>
          <p className="text-sm text-muted mt-1 mb-4">Review user-submitted reports and resolve issues.</p>
          <Button asChild variant="secondary" size="sm">
            <Link to="/admin/reports">Review reports</Link>
          </Button>
        </Card>
      </div>
    </div>
  );
};
