import type { AssessmentDifficulty } from '../../types/assessments';

const styles: Record<AssessmentDifficulty, string> = {
  beginner: 'bg-success-light text-success',
  intermediate: 'bg-warning-light text-warning',
  advanced: 'bg-accent-light text-accent-hover',
};

export const DifficultyBadge = ({ difficulty }: { difficulty: AssessmentDifficulty }) => (
  <span
    className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium capitalize ${styles[difficulty]}`}
  >
    {difficulty}
  </span>
);
