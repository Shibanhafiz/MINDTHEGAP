import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';

export const Career = () => (
  <div>
    <h1 className="text-2xl font-bold text-slate-900 mb-6">Career gap analysis</h1>
    <Card className="max-w-lg">
      <h3 className="font-bold text-slate-900 mb-4">Analyze a job description</h3>
      <p className="text-sm text-slate-600 mb-6">
        Paste a job description to extract technical skills and compare them
        against your skill evidence.
      </p>
      <textarea
        className="w-full border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        rows={6}
        placeholder="Paste job description here..."
      />
      <Button variant="primary" className="w-full mt-4">
        Analyze gap
      </Button>
    </Card>

    <EmptyState
      title="No gap analyses"
      description="Submit a job description to see your skill match analysis."
      action={<Button variant="primary">Analyze a job description</Button>}
    />
  </div>
);
