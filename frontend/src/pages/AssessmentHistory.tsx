import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DifficultyBadge } from '../components/assessments/DifficultyBadge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Loading } from '../components/ui/Loading';
import { api } from '../lib/api';
import { errorMessage, formatDateTime } from '../lib/format';
import type { AttemptHistory } from '../types/assessments';

const PAGE_SIZE = 10;

export const AssessmentHistory = () => {
  const [data, setData] = useState<AttemptHistory | null>(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const history = await api.get<AttemptHistory>(
        `/api/v1/assessments/attempts?limit=${PAGE_SIZE}&offset=${offset}`,
      );
      setData(history);
    } catch (err) {
      setError(errorMessage(err, 'Unable to load your attempt history.'));
    } finally {
      setLoading(false);
    }
  }, [offset]);

  useEffect(() => {
    let active = true;
    api
      .get<AttemptHistory>(
        `/api/v1/assessments/attempts?limit=${PAGE_SIZE}&offset=${offset}`,
      )
      .then((history) => {
        if (!active) return;
        setData(history);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(errorMessage(err, 'Unable to load your attempt history.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [offset]);

  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <Link to="/assessments" className="text-sm text-accent hover:underline">
            ← All assessments
          </Link>
          <h1 className="text-2xl font-semibold text-ink mt-2">Attempt history</h1>
          <p className="text-sm text-muted mt-1">
            Every assessment attempt you have started, newest first.
          </p>
        </div>
        <Button asChild variant="secondary">
          <Link to="/assessments">Browse assessments</Link>
        </Button>
      </div>

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{error}</span>
          <Button variant="secondary" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      )}

      {loading && !data ? (
        <Loading>Loading history…</Loading>
      ) : data && data.items.length === 0 ? (
        <EmptyState
          title="No attempts yet"
          description="Start an assessment to see your results and progress here."
          action={
            <Button asChild>
              <Link to="/assessments">Browse assessments</Link>
            </Button>
          }
        />
      ) : (
        data && (
          <Card className="p-0">
            <ul className="divide-y divide-slate-100">
              {data.items.map((item) => {
                const submitted = item.status === 'submitted';
                const passThreshold = data.pass_threshold ?? 60;
                const passed =
                  item.passed ??
                  (item.score_percentage != null &&
                    item.score_percentage >= passThreshold);
                const target = submitted
                  ? `/assessments/attempts/${item.id}/result`
                  : `/assessments/attempts/${item.id}`;
                return (
                  <li
                    key={item.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={target}
                          className="font-medium text-ink hover:text-accent"
                        >
                          {item.skill_name}
                        </Link>
                        <DifficultyBadge difficulty={item.difficulty} />
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium ${
                            submitted
                              ? 'bg-green-100 text-success'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {submitted ? 'Submitted' : 'In progress'}
                        </span>
                        {submitted && (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium ${
                              passed
                                ? 'bg-accent-light text-accent-hover'
                                : 'bg-error-light text-error'
                            }`}
                          >
                            {passed ? 'Passed' : 'Not passed'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted mt-1">
                        {submitted ? 'Submitted' : 'Started'}{' '}
                        {formatDateTime(
                          submitted && item.submitted_at
                            ? item.submitted_at
                            : item.started_at,
                        )}{' '}
                        · {item.total_questions} questions
                      </p>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="text-right">
                        <p className="text-sm font-semibold text-ink">
                          {submitted && item.score_percentage != null
                            ? `${item.score_percentage.toFixed(2)}%`
                            : 'Not scored'}
                        </p>
                        <p className="text-xs text-muted">
                          {submitted
                            ? `${item.correct_answers}/${item.total_questions} correct · pass mark ${passThreshold}%`
                            : 'Resume to finish'}
                        </p>
                      </div>
                      <Button asChild variant="secondary">
                        <Link to={target}>
                          {submitted ? 'Review' : 'Resume'}
                        </Link>
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        )
      )}

      {data && data.total > 0 && (
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-muted">
          <p>
            Page {page} of {totalPages} · {data.total} attempt
            {data.total === 1 ? '' : 's'}
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={loading || offset === 0}
              onClick={() => {
                setLoading(true);
                setOffset(Math.max(0, offset - PAGE_SIZE));
              }}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              disabled={loading || offset + PAGE_SIZE >= data.total}
              onClick={() => {
                setLoading(true);
                setOffset(offset + PAGE_SIZE);
              }}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
