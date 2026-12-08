import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';

export const GitHub = () => (
  <div>
    <h1 className="text-2xl font-bold text-slate-900 mb-6">GitHub</h1>
    <Card className="max-w-md">
      <h3 className="font-bold text-slate-900 mb-4">Connect GitHub</h3>
      <p className="text-sm text-slate-600 mb-6">
        Connect your GitHub account to analyze repositories and detect
        technologies. Repository activity is skill evidence — not a proficiency
        claim.
      </p>
      <Button variant="primary" className="w-full mb-4">
        Connect GitHub
      </Button>
      <EmptyState
        title="No repositories"
        description="Connect your GitHub account and select repositories to analyze."
      />
    </Card>
  </div>
);
