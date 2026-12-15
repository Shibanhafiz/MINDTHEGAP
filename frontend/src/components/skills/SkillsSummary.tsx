import { Card } from '../ui/Card';
import type { SkillSummary } from '../../types/skills';

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink tracking-tight tabular-nums">
        {value}
      </p>
    </div>
  );
}

export function SkillsSummary({ summary }: { summary: SkillSummary }) {
  const categories = Object.entries(summary.by_category).sort((a, b) => b[1] - a[1]);

  return (
    <Card className="mb-6">
      <h2 className="text-base font-semibold text-ink mb-4">Skills summary</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        <Stat label="Total skills" value={summary.total} />
        <Stat label="Beginner" value={summary.beginner} />
        <Stat label="Intermediate" value={summary.intermediate} />
        <Stat label="Advanced" value={summary.advanced} />
      </div>
      {categories.length > 0 && (
        <div className="mt-6 border-t border-border pt-4">
          <p className="text-sm font-medium text-ink-muted mb-2">By category</p>
          <div className="flex flex-wrap gap-2">
            {categories.map(([name, count]) => (
              <span
                key={name}
                className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium bg-surface-secondary text-ink-muted"
              >
                {name}: {count}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
