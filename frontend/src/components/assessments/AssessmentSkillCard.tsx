import { Link } from 'react-router-dom';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import type { AssessmentSkillSummary } from '../../types/assessments';
import { DifficultyBadge } from './DifficultyBadge';

export const AssessmentSkillCard = ({ skill }: { skill: AssessmentSkillSummary }) => {
  const available = skill.difficulties.filter((item) => item.available);

  return (
    <Card className="flex flex-col">
      <div>
        <h3 className="text-lg font-bold text-slate-900">{skill.skill_name}</h3>
        <p className="text-sm text-slate-600">
          {skill.category_name || 'Uncategorized'}
        </p>
      </div>

      <ul className="mt-4 space-y-2 text-sm">
        {skill.difficulties.map((item) => (
          <li
            key={item.difficulty}
            className="flex items-center justify-between gap-3"
          >
            <DifficultyBadge difficulty={item.difficulty} />
            <span className="text-slate-600">
              {item.available
                ? 'Available'
                : `${item.question_count} question${item.question_count === 1 ? '' : 's'} available`}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-5">
        <Button
          asChild
          variant={available.length > 0 ? 'primary' : 'secondary'}
          className="w-full"
        >
          <Link to={`/assessments/${skill.skill_id}`}>
            {available.length > 0 ? 'View assessment' : 'View details'}
          </Link>
        </Button>
      </div>
    </Card>
  );
};
