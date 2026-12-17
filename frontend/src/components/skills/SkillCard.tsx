import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import type { UserSkill } from '../../types/skills';
import type { AttemptHistoryItem } from '../../types/assessments';

interface SkillCardProps {
  skill: UserSkill;
  assessment?: AttemptHistoryItem | null;
  passThreshold?: number;
  onEdit: (skill: UserSkill) => void;
  onDelete: (skill: UserSkill) => void;
}

const scoreFormat = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const sourceLabels: Record<string, string> = {
  academic: 'Academic',
  self_learning: 'Self learning',
  project: 'Project',
  internship: 'Internship',
  certification: 'Certification',
  other: 'Other',
};

const difficultyLabels: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export function SkillCard({
  skill,
  assessment,
  passThreshold = 60,
  onEdit,
  onDelete,
}: SkillCardProps) {
  const [confirming, setConfirming] = useState(false);
  const verified =
    skill.verified === true || skill.evidence_type === 'assessment_verified';
  const verifiedDifficulty = skill.source?.startsWith('assessment:')
    ? skill.source.slice('assessment:'.length)
    : null;
  const assessmentPassed = assessment
    ? (assessment.passed ??
      Number(assessment.score_percentage ?? 0) >= passThreshold)
    : false;

  return (
    <Card className="flex flex-col h-full">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-ink truncate" title={skill.skill_name}>{skill.skill_name}</h3>
          <p className="text-sm text-muted mt-0.5">
            {skill.category_name || 'Uncategorized'}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium bg-accent-light text-accent-hover capitalize">
            {skill.proficiency_level}
          </span>
          <Badge variant={verified ? 'assess' : 'unassessed'}>
            {verified ? 'Assessment-verified' : 'Self-declared'}
          </Badge>
        </div>
      </div>

      <dl className="mt-4 space-y-1.5 text-sm text-muted flex-1">
        <div className="flex justify-between gap-3">
          <dt>Source</dt>
          <dd className="text-right text-ink">
            {sourceLabels[skill.acquisition_source] || skill.acquisition_source}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Evidence</dt>
          <dd className="text-right text-ink">
            {verified ? (
              <>
                <span className="block">Assessment-verified</span>
                {(verifiedDifficulty || skill.confidence != null) && (
                  <span className="block text-xs text-muted mt-0.5">
                    {verifiedDifficulty
                      ? `${difficultyLabels[verifiedDifficulty] || verifiedDifficulty} assessment`
                      : 'Passed assessment'}
                    {skill.confidence != null ? ` · ${skill.confidence}% score` : ''}
                  </span>
                )}
              </>
            ) : (
              'Self-declared'
            )}
          </dd>
        </div>
        {skill.years_of_experience !== null &&
          skill.years_of_experience !== undefined && (
            <div className="flex justify-between gap-3">
              <dt>Experience</dt>
              <dd className="text-right text-ink">
                {skill.years_of_experience}&nbsp;years
              </dd>
            </div>
          )}
        {skill.notes && (
          <div className="pt-2 border-t border-border">
            <dt className="mb-1">Notes</dt>
            <dd className="text-ink whitespace-pre-wrap break-words">{skill.notes}</dd>
          </div>
        )}
      </dl>

      {skill.evidence_url &&
        (/^https?:\/\//i.test(skill.evidence_url.trim()) ? (
          <a
            href={skill.evidence_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 text-sm text-accent-hover hover:underline break-all"
          >
            View evidence
          </a>
        ) : (
          <span className="mt-3 block text-sm text-muted break-all">{skill.evidence_url}</span>
        ))}

      {assessment && (
        <div
          className={`mt-3 rounded-lg border p-3 text-sm ${
            assessmentPassed
              ? 'border-success/20 bg-success-light'
              : 'border-error/20 bg-error-light'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span
              className={`font-medium ${
                assessmentPassed ? 'text-success' : 'text-error'
              }`}
            >
              Latest assessment
            </span>
            <span
              className={`font-semibold tabular-nums ${
                assessmentPassed ? 'text-success' : 'text-error'
              }`}
            >
              {scoreFormat.format(Number(assessment.score_percentage ?? 0))}%
            </span>
          </div>
          <p
            className={`text-xs mt-1 ${
              assessmentPassed ? 'text-success' : 'text-error'
            }`}
          >
            {assessment.difficulty} · {assessment.correct_answers}/
            {assessment.total_questions} correct ·{' '}
            {assessmentPassed
              ? 'Passed'
              : `Not passed (needs ${passThreshold}%)`}
          </p>
          <Link
            to={`/assessments/attempts/${assessment.id}/result`}
            className={`inline-block mt-2 text-xs font-medium hover:underline ${
              assessmentPassed ? 'text-success' : 'text-error'
            }`}
          >
            Review result
          </Link>
        </div>
      )}

      {!verified && (
        <Link
          to={`/assessments/${skill.skill_id}`}
          className="mt-3 text-sm font-medium text-accent hover:underline"
        >
          {assessment && !assessmentPassed
            ? 'Retake assessment to verify'
            : 'Verify with assessment'}
        </Link>
      )}

      <div className="mt-auto pt-4 flex gap-2">
        {confirming ? (
          <>
            <Button variant="danger" size="sm" onClick={() => onDelete(skill)}>
              Confirm delete
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" size="sm" onClick={() => onEdit(skill)}>
              Edit
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
              Delete
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}
