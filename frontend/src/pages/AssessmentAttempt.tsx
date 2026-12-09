import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { AttemptQuestionCard } from '../components/assessments/AttemptQuestionCard';
import { DifficultyBadge } from '../components/assessments/DifficultyBadge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Loading } from '../components/ui/Loading';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type {
  AnswerSaved,
  AssessmentAttempt as AttemptData,
  AssessmentSubmitResult,
} from '../types/assessments';

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export const AssessmentAttemptPage = () => {
  const { attemptId = '' } = useParams();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState<AttemptData | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [savingQuestion, setSavingQuestion] = useState<string | null>(null);
  const [savedQuestion, setSavedQuestion] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const applyAttempt = useCallback((data: AttemptData) => {
    setAttempt(data);
    const initial: Record<string, string> = {};
    for (const question of data.questions) {
      if (question.selected_option_id) {
        initial[question.id] = question.selected_option_id;
      }
    }
    setAnswers(initial);
    setError('');
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get<AttemptData>(
        `/api/v1/assessments/attempts/${attemptId}`,
      );
      applyAttempt(data);
    } catch (err) {
      setError(message(err, 'Unable to load this assessment attempt.'));
    } finally {
      setLoading(false);
    }
  }, [attemptId, applyAttempt]);

  useEffect(() => {
    let active = true;
    api
      .get<AttemptData>(`/api/v1/assessments/attempts/${attemptId}`)
      .then((data) => {
        if (active) applyAttempt(data);
      })
      .catch((err) => {
        if (active) {
          setError(message(err, 'Unable to load this assessment attempt.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attemptId, applyAttempt]);

  const selectOption = async (questionId: string, optionId: string) => {
    if (!attempt || savingQuestion || submitting) return;
    const previous = answers[questionId];
    setAnswers((current) => ({ ...current, [questionId]: optionId }));
    setSavingQuestion(questionId);
    setSavedQuestion(null);
    setSaveError('');
    try {
      await api.post<AnswerSaved>(
        `/api/v1/assessments/attempts/${attempt.id}/answers`,
        { question_id: questionId, selected_option_id: optionId },
      );
      setSavedQuestion(questionId);
    } catch (err) {
      setAnswers((current) => {
        const next = { ...current };
        if (previous) next[questionId] = previous;
        else delete next[questionId];
        return next;
      });
      setSaveError(message(err, 'Unable to save that answer.'));
    } finally {
      setSavingQuestion(null);
    }
  };

  const submit = async () => {
    if (!attempt || submitting) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      await api.post<AssessmentSubmitResult>(
        `/api/v1/assessments/attempts/${attempt.id}/submit`,
      );
      navigate(`/assessments/attempts/${attempt.id}/result`, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        navigate(`/assessments/attempts/${attempt.id}/result`, { replace: true });
        return;
      }
      setSubmitError(message(err, 'Unable to submit this assessment.'));
      setSubmitting(false);
    }
  };

  if (loading) {
    return <Loading>Loading attempt…</Loading>;
  }

  if (error || !attempt) {
    return (
      <div>
        <div className="mb-4 flex items-center justify-between gap-4 bg-red-50 border border-red-100 text-red-800 rounded-md p-4 text-sm">
          <span>{error || 'Attempt not found.'}</span>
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

  if (attempt.status === 'submitted') {
    return (
      <Navigate
        to={`/assessments/attempts/${attempt.id}/result`}
        replace
      />
    );
  }

  const answeredCount = Object.keys(answers).length;
  const percentage = attempt.total_questions
    ? Math.round((answeredCount / attempt.total_questions) * 100)
    : 0;
  const unanswered = attempt.total_questions - answeredCount;

  return (
    <div>
      <div className="mb-6">
        <Link to="/assessments" className="text-sm text-indigo-600 hover:underline">
          ← All assessments
        </Link>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <h1 className="text-2xl font-bold text-slate-900">
            {attempt.skill_name} assessment
          </h1>
          <DifficultyBadge difficulty={attempt.difficulty} />
        </div>
        <p className="text-sm text-slate-600 mt-1">
          {attempt.total_questions} questions · started {formatDateTime(attempt.started_at)}
        </p>
      </div>

      <Card className="mb-6">
        <div className="flex items-center justify-between text-sm text-slate-700">
          <span>
            {answeredCount} of {attempt.total_questions} answered
          </span>
          <span className="font-medium">{percentage}%</span>
        </div>
        <div
          className="mt-2 h-2 w-full rounded bg-slate-100"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={attempt.total_questions}
          aria-valuenow={answeredCount}
        >
          <div
            className="h-2 rounded bg-indigo-600 transition-all"
            style={{ width: `${percentage}%` }}
          />
        </div>
        <p className="text-xs text-slate-500 mt-2">
          Answers are saved automatically. You can change an answer until you submit.
        </p>
      </Card>

      {saveError && (
        <p
          role="alert"
          className="mb-4 text-sm text-red-700 bg-red-50 border border-red-100 rounded-md p-3"
        >
          {saveError}
        </p>
      )}

      <div className="space-y-4">
        {attempt.questions.map((question, index) => (
          <AttemptQuestionCard
            key={question.id}
            question={question}
            index={index + 1}
            selectedOptionId={answers[question.id]}
            saving={savingQuestion === question.id}
            saved={
              savedQuestion === question.id && Boolean(answers[question.id])
            }
            disabled={savingQuestion !== null || submitting}
            onSelect={(questionId, optionId) =>
              void selectOption(questionId, optionId)
            }
          />
        ))}
      </div>

      <div className="mt-6">
        {submitError && (
          <p
            role="alert"
            className="mb-4 text-sm text-red-700 bg-red-50 border border-red-100 rounded-md p-3"
          >
            {submitError}
          </p>
        )}

        {confirming ? (
          <Card>
            <h2 className="text-lg font-bold text-slate-900">Submit this attempt?</h2>
            <p className="text-sm text-slate-600 mt-2">
              You answered {answeredCount} of {attempt.total_questions} questions.
              {unanswered > 0 && (
                <>
                  {' '}
                  The {unanswered} unanswered question{unanswered === 1 ? '' : 's'}{' '}
                  will count as incorrect.
                </>
              )}{' '}
              A submitted attempt cannot be changed.
            </p>
            <div className="flex flex-wrap gap-2 mt-4">
              <Button
                disabled={submitting || savingQuestion !== null}
                onClick={() => void submit()}
              >
                {submitting ? 'Submitting…' : 'Confirm submit'}
              </Button>
              <Button
                variant="ghost"
                disabled={submitting}
                onClick={() => setConfirming(false)}
              >
                Keep working
              </Button>
            </div>
          </Card>
        ) : (
          <Card className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-900">
                Ready to see your result?
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {unanswered > 0
                  ? `${unanswered} unanswered question${unanswered === 1 ? '' : 's'} will be marked incorrect.`
                  : 'All questions answered.'}
              </p>
            </div>
            <Button
              disabled={submitting || savingQuestion !== null}
              onClick={() => setConfirming(true)}
            >
              Submit assessment
            </Button>
          </Card>
        )}
      </div>
    </div>
  );
};
