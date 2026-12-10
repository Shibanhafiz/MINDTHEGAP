import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Loading } from '../../components/ui/Loading';
import { ApiError, api } from '../../lib/api';
import type { AdminStats } from '../../types/admin';

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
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

  if (loading) return <Loading>Loading admin dashboard...</Loading>;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Administration</h1>
        <p className="text-sm text-slate-600 mt-1">Platform overview and management tools. All data shown is from live records.</p>
      </div>

      {error && <div className="mb-4 bg-red-50 border border-red-100 text-red-800 rounded-md p-4 text-sm">{error}</div>}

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

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-slate-900">User management</h2>
          <p className="text-sm text-slate-600 mt-1 mb-4">Review accounts and disable/reactivate access when needed.</p>
          <Link className="text-sm font-medium text-indigo-600 hover:text-indigo-700" to="/admin/users">Manage users</Link>
        </Card>
        <Card>
          <h2 className="font-semibold text-slate-900">Assessment question bank</h2>
          <p className="text-sm text-slate-600 mt-1 mb-4">Create and maintain assessment questions and options.</p>
          <Link className="text-sm font-medium text-indigo-600 hover:text-indigo-700" to="/admin/questions">Manage questions</Link>
        </Card>
        <Card>
          <h2 className="font-semibold text-slate-900">Opportunities</h2>
          <p className="text-sm text-slate-600 mt-1 mb-4">Publish internships/jobs and keep listings accurate.</p>
          <Link className="text-sm font-medium text-indigo-600 hover:text-indigo-700" to="/admin/opportunities">Manage opportunities</Link>
        </Card>
        <Card>
          <h2 className="font-semibold text-slate-900">Reports</h2>
          <p className="text-sm text-slate-600 mt-1 mb-4">Review user-submitted reports and resolve issues.</p>
          <Link className="text-sm font-medium text-indigo-600 hover:text-indigo-700" to="/admin/reports">Review reports</Link>
        </Card>
      </div>
    </div>
  );
};
