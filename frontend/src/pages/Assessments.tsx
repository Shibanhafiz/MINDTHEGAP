import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';

export const Assessments = () => (
  <div>
    <div className="flex items-center justify-between mb-6">
      <h1 className="text-2xl font-bold text-slate-900">Assessments</h1>
      <Button variant="primary">Browse assessments</Button>
    </div>

    <EmptyState
      title="No assessments taken"
      description="Take MCQs or coding challenges to verify your skills."
      action={<Button variant="primary">Take an assessment</Button>}
    />

    <Card className="mt-6">
      <h3 className="font-bold text-slate-900 mb-4">Available assessments (coming soon)</h3>
      <p className="text-sm text-slate-600">
        MCQs and coding challenges with test-case evaluation.
      </p>
    </Card>
  </div>
);
