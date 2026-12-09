import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import type { UserSkill } from '../../types/skills';
import type { AttemptHistoryItem } from '../../types/assessments';

interface SkillCardProps {
  skill: UserSkill;
  assessment?: AttemptHistoryItem | null;
  onEdit: (skill: UserSkill) => void;
  onDelete: (skill: UserSkill) => void;
}

const sourceLabels: Record<string, string> = {
  academic: 'Academic',
  self_learning: 'Self learning',
  project: 'Project',
  internship: 'Internship',
  certification: 'Certification',
  other: 'Other',
};

export function SkillCard({ skill, assessment, onEdit, onDelete }: SkillCardProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">{skill.skill_name}</h3>
          <p className="text-sm text-slate-600">
            {skill.category_name || 'Uncategorized'}
          </p>
        </div>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium bg-indigo-100 text-indigo-700 capitalize">
          {skill.proficiency_level}
        </span>
      </div>

      <dl className="mt-4 space-y-1 text-sm text-slate-600">
        <div className="flex justify-between gap-3">
          <dt>Source</dt>
          <dd className="text-right text-slate-900">
            {sourceLabels[skill.acquisition_source] || skill.acquisition_source}
          </dd>
        </div>
        {skill.years_of_experience !== null &&
          skill.years_of_experience !== undefined && (
            <div className="flex justify-between gap-3">
              <dt>Experience</dt>
              <dd className="text-right text-slate-900">
                {skill.years_of_experience} years
              </dd>
            </div>
          )}
        {skill.notes && (
          <div className="pt-2 border-t border-slate-200">
            <dt className="mb-1">Notes</dt>
            <dd className="text-slate-900">{skill.notes}</dd>
          </div>
        )}
      </dl>

      {skill.evidence_url && (
        <a
          href={skill.evidence_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 text-sm text-indigo-600 hover:underline break-all"
        >
          View evidence
        </a>
      )}

      {assessment && (
        <div className="mt-3 rounded-md border border-green-200 bg-green-50 p-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-green-800">Latest assessment</span>
            <span className="font-bold text-green-800">
              {Number(assessment.score_percentage ?? 0).toFixed(2)}%
            </span>
          </div>
          <p className="text-xs text-green-700 mt-1 capitalize">
            {assessment.difficulty} · {assessment.correct_answers}/
            {assessment.total_questions} correct
          </p>
          <Link
            to={`/assessments/attempts/${assessment.id}/result`}
            className="inline-block mt-2 text-xs font-medium text-green-800 hover:underline"
          >
            Review result
          </Link>
        </div>
      )}

      <div className="mt-auto pt-4 flex gap-2">
        {confirming ? (
          <>
            <Button variant="danger" onClick={() => onDelete(skill)}>
              Confirm delete
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => onEdit(skill)}>
              Edit
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(true)}>
              Delete
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}
