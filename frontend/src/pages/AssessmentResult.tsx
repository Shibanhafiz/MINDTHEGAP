import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DifficultyBadge } from '../components/assessments/DifficultyBadge';
import { ResultQuestionCard } from '../components/assessments/ResultQuestionCard';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Loading } from '../components/ui/Loading';
import { ApiError, api } from '../lib/api';
import { formatDateTime, formatDuration } from '../lib/format';
import type { AttemptResult } from '../types/assessments';

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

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
      setError(message(err, 'Unable to load this assessment result.'));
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
        setError(message(err, 'Unable to load this assessment result.'));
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
        <div className="mb-4 flex items-center justify-between gap-4 bg-red-50 border border-red-100 text-red-800 rounded-md p-4 text-sm">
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

  return (
    <div>
      <div className="mb-6">
        <Link to="/assessments" className="text-sm text-indigo-600 hover:underline">
          ← All assessments
        </Link>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <h1 className="text-2xl font-bold text-slate-900">
            {result.skill_name} result
          </h1>
          <DifficultyBadge difficulty={result.difficulty} />
        </div>
        <p className="text-sm text-slate-600 mt-1">
          Submitted {formatDateTime(result.submitted_at)}
        </p>
      </div>

      <Card className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div>
            <p className="text-sm text-slate-500">Score</p>
            <p className="text-5xl font-bold text-slate-900 mt-1">
              {result.score_percentage.toFixed(2)}%
            </p>
            <p className="text-sm font-medium text-indigo-600 mt-2">
              {performanceLabel(result.score_percentage)}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-6 text-sm">
            <div>
              <dt className="text-slate-500">Correct</dt>
              <dd className="text-slate-900 font-semibold mt-1">
                {result.correct_answers}/{result.total_questions}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Time taken</dt>
              <dd className="text-slate-900 font-semibold mt-1">
                {formatDuration(result.time_taken_seconds)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Questions</dt>
              <dd className="text-slate-900 font-semibold mt-1">
                {result.total_questions}
              </dd>
            </div>
          </dl>
        </div>
        <p className="text-xs text-slate-500 mt-6 border-t border-slate-100 pt-4">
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

      <h2 className="text-lg font-bold text-slate-900 mb-4">Review answers</h2>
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
