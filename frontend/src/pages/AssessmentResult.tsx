import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DifficultyBadge } from '../components/assessments/DifficultyBadge';
import { ResultQuestionCard } from '../components/assessments/ResultQuestionCard';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Loading } from '../components/ui/Loading';
import { api } from '../lib/api';
import { errorMessage, formatDateTime, formatDuration } from '../lib/format';
import type { AttemptResult } from '../types/assessments';

function performanceLabel(score: number): string {
  if (score >= 80) return 'Strong result';
  if (score >= 50) return 'Solid progress';
  return 'More practice needed';
}

export const AssessmentResultPage = () => {
  const { attemptId = '' } = useParams();
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get<AttemptResult>(
        `/api/v1/assessments/attempts/${attemptId}/result`,
      );
      setResult(data);
    } catch (err) {
      setError(errorMessage(err, 'Unable to load this assessment result.'));
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    let active = true;
    api
      .get<AttemptResult>(`/api/v1/assessments/attempts/${attemptId}/result`)
      .then((data) => {
        if (!active) return;
        setResult(data);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(errorMessage(err, 'Unable to load this assessment result.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attemptId]);

  if (loading) {
    return <Loading>Loading result…</Loading>;
  }

  if (error || !result) {
    return (
      <div>
        <div role="alert" className="mb-4 flex items-center justify-between gap-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{error || 'Result not found.'}</span>
          <Button variant="secondary" onClick={() => void load()}>
            Retry
          </Button>
        </div>
        <Button asChild variant="ghost">
          <Link to="/assessments">Back to assessments</Link>
        </Button>
      </div>
    );
  }

  const passThreshold = result.pass_threshold ?? 60;
  const passed =
    result.passed ?? result.score_percentage >= passThreshold;

  return (
    <div>
      <div className="mb-6">
        <Link to="/assessments" className="text-sm text-accent hover:underline">
          ← All assessments
        </Link>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <h1 className="text-2xl font-semibold text-ink">
            {result.skill_name} result
          </h1>
          <DifficultyBadge difficulty={result.difficulty} />
        </div>
        <p className="text-sm text-muted mt-1">
          Submitted {formatDateTime(result.submitted_at)}
        </p>
      </div>

      <Card className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div>
            <p className="text-sm text-muted">Score</p>
            <p className="text-5xl font-semibold text-ink mt-1">
              {result.score_percentage.toFixed(2)}%
            </p>
            <p className="text-sm font-medium text-accent mt-2">
              {performanceLabel(result.score_percentage)}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-6 text-sm">
            <div>
              <dt className="text-muted">Correct</dt>
              <dd className="text-ink font-semibold mt-1">
                {result.correct_answers}/{result.total_questions}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Time taken</dt>
              <dd className="text-ink font-semibold mt-1">
                {formatDuration(result.time_taken_seconds)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Questions</dt>
              <dd className="text-ink font-semibold mt-1">
                {result.total_questions}
              </dd>
            </div>
          </dl>
        </div>
        <div
          role="status"
          className={`mt-6 rounded-lg border p-4 text-sm ${
            passed
              ? 'border-success/20 bg-success-light text-success'
              : 'border-error/20 bg-error-light text-error'
          }`}
        >
          <p className="font-semibold">
            {passed ? 'Passed' : 'Not passed yet'} · pass mark {passThreshold}%
          </p>
          <p className="mt-1">
            {passed
              ? `You passed this assessment. ${result.skill_name} now has an assessment-verified record on your skills profile. Any details you declared yourself are kept unchanged.`
              : `You need ${passThreshold}% to pass. Your skills profile was not changed. Review the explanations below and retake when you are ready.`}
          </p>
          {passed && (
            <Link
              to="/skills"
              className="inline-block mt-2 font-medium underline underline-offset-2"
            >
              View verified skills
            </Link>
          )}
        </div>
        <p className="text-xs text-muted mt-6 border-t border-border-light pt-4">
          This attempt is locked. Take the assessment again at the same difficulty to
          improve your score.
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          <Button asChild>
            <Link to={`/assessments/${result.skill_id}`}>Retake assessment</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link to="/assessments/history">Attempt history</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/assessments">All assessments</Link>
          </Button>
        </div>
      </Card>

      <h2 className="text-lg font-semibold text-ink mb-4">Review answers</h2>
      <div className="space-y-4">
        {result.questions.map((question, index) => (
          <ResultQuestionCard
            key={question.id}
            question={question}
            index={index + 1}
          />
        ))}
      </div>
    </div>
  );
};
