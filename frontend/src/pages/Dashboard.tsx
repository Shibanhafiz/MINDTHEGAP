import { useAuth } from '../hooks/useAuth';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { Link } from 'react-router-dom';

export const Dashboard = () => {
  const { user } = useAuth();

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-600">
            Welcome back{user ? `, ${user.email}` : ''}.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card className="p-6">
          <p className="text-sm text-slate-500">Skills assessed</p>
          <p className="text-2xl font-bold text-slate-900">0</p>
        </Card>
        <Card className="p-6">
          <p className="text-sm text-slate-500">Gap analyses</p>
          <p className="text-2xl font-bold text-slate-900">0</p>
        </Card>
        <Card className="p-6">
          <p className="text-sm text-slate-500">Roadmap progress</p>
          <p className="text-2xl font-bold text-slate-900">0%</p>
        </Card>
      </div>

      <EmptyState
        title="No data yet"
        description="Start by creating your profile, taking an assessment, or analyzing a job description."
        action={
          <div className="flex gap-2">
            <Button asChild variant="primary">
              <Link to="/assessments">Take an assessment</Link>
            </Button>
            <Button variant="secondary">Analyze a job description</Button>
          </div>
        }
      />
    </div>
  );
};
