import type { AssessmentDifficulty } from '../../types/assessments';

const styles: Record<AssessmentDifficulty, string> = {
  beginner: 'bg-emerald-100 text-emerald-700',
  intermediate: 'bg-amber-100 text-amber-700',
  advanced: 'bg-rose-100 text-rose-700',
};

export const DifficultyBadge = ({ difficulty }: { difficulty: AssessmentDifficulty }) => (
  <span
    className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium capitalize ${styles[difficulty]}`}
  >
    {difficulty}
  </span>
);
