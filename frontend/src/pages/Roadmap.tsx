import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';

export const Roadmap = () => (
  <div>
    <h1 className="text-2xl font-semibold text-ink mb-6">Learning roadmap</h1>
    <Card className="max-w-lg glass-peach" material="glass">
      <h2 className="font-semibold text-ink mb-4">Your roadmap (coming soon)</h2>
      <p className="text-sm text-muted mb-6">
        Get personalized learning priorities, milestones, and project
        suggestions based on your career gap analysis.
      </p>
      <Button variant="primary" className="w-full">
        Generate roadmap
      </Button>
    </Card>

    <EmptyState
      title="No roadmap yet"
      description="Complete a gap analysis to generate your personalized learning roadmap."
    />
  </div>
);
