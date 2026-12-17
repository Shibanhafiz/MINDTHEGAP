import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DifficultyBadge } from '../components/assessments/DifficultyBadge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Loading } from '../components/ui/Loading';
import { api } from '../lib/api';
import { errorMessage } from '../lib/format';
import type {
  AssessmentAttempt,
  AssessmentDetail,
  AssessmentDifficulty,
} from '../types/assessments';

export const AssessmentInstructions = () => {
  const { skillId = '' } = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<AssessmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [startError, setStartError] = useState('');
  const [starting, setStarting] = useState<AssessmentDifficulty | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get<AssessmentDetail>(`/api/v1/assessments/${skillId}`);
      setDetail(data);
    } catch (err) {
      setError(errorMessage(err, 'Unable to load this assessment.'));
    } finally {
      setLoading(false);
    }
  }, [skillId]);

  useEffect(() => {
    let active = true;
    api
      .get<AssessmentDetail>(`/api/v1/assessments/${skillId}`)
      .then((data) => {
        if (!active) return;
        setDetail(data);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(errorMessage(err, 'Unable to load this assessment.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [skillId]);

  const start = async (difficulty: AssessmentDifficulty) => {
    if (starting) return;
    setStarting(difficulty);
    setStartError('');
    try {
      const attempt = await api.post<AssessmentAttempt>(
        `/api/v1/assessments/${skillId}/start`,
        { difficulty },
      );
      navigate(`/assessments/attempts/${attempt.id}`);
    } catch (err) {
      setStartError(errorMessage(err, 'Unable to start this assessment.'));
    } finally {
      setStarting(null);
    }
  };

  if (loading) {
    return <Loading>Loading assessment…</Loading>;
  }

  if (error || !detail) {
    return (
      <div>
        <div role="alert" className="mb-4 flex items-center justify-between gap-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{error || 'Assessment not found.'}</span>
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
        <Link
          to="/assessments"
          className="text-sm text-accent hover:underline"
        >
          ← All assessments
        </Link>
        <h1 className="mtg-page-title mt-3">{detail.skill_name}</h1>
        <p className="text-sm text-muted mt-1">
          {detail.category_name || 'Uncategorized'}
        </p>
        {detail.description && (
          <p className="text-sm text-muted mt-2 max-w-3xl">{detail.description}</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card>
            <h2 className="text-lg font-semibold text-ink mb-4">Choose a difficulty</h2>
            {startError && (
              <p
                role="alert"
                className="mb-4 text-sm text-error bg-error-light border border-error/20 rounded-lg p-3"
              >
                {startError}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {detail.difficulties.map((item) => (
                <div
                  key={item.difficulty}
                  className="border border-border rounded-lg p-4 flex flex-col"
                >
                  <DifficultyBadge difficulty={item.difficulty} />
                  <p className="text-sm text-muted mt-3">
                    {item.available
                      ? `${item.question_count} questions ready`
                      : 'Not enough questions yet'}
                  </p>
                  <Button
                    className="mt-4 w-full"
                    disabled={!item.available || starting !== null}
                    onClick={() => void start(item.difficulty)}
                  >
                    {starting === item.difficulty ? 'Starting…' : 'Start'}
                  </Button>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted mt-4">
              An unfinished attempt at the same skill and difficulty is resumed instead
              of creating a new one.
            </p>
          </Card>
        </div>

        <Card>
          <h2 className="text-lg font-semibold text-ink mb-3">How it works</h2>
          <ol className="list-decimal list-inside space-y-2 text-sm text-muted">
            <li>Answer {detail.questions_per_attempt} multiple-choice questions.</li>
            <li>Each question has exactly one correct option.</li>
            <li>Your answers are saved automatically as you go.</li>
            <li>Submit when you are ready; scoring happens on the server.</li>
            <li>
              Score at least {detail.pass_threshold ?? 60}% to pass. Passing adds an
              assessment-verified record for this skill without overwriting details
              you declared yourself.
            </li>
            <li>Review the result and explanations afterwards.</li>
          </ol>
          <p className="text-xs text-muted mt-4">
            Unanswered questions count as incorrect. A submitted attempt cannot be
            changed, so you can retake the assessment to improve your score. A failed
            attempt never removes existing skill records or earlier verification.
          </p>
          <Button asChild variant="secondary" className="mt-4 w-full">
            <Link to="/assessments/history">View attempt history</Link>
          </Button>
        </Card>
      </div>
    </div>
  );
};
