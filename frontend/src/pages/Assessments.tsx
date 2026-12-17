import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AssessmentSkillCard } from '../components/assessments/AssessmentSkillCard';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Loading } from '../components/ui/Loading';
import { api } from '../lib/api';
import type { AssessmentCatalogue } from '../types/assessments';
import { errorMessage } from '../lib/format';

export const Assessments = () => {
  const [catalogue, setCatalogue] = useState<AssessmentCatalogue | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get<AssessmentCatalogue>('/api/v1/assessments/catalogue');
      setCatalogue(data);
    } catch (err) {
      setError(errorMessage(err, 'Unable to load the assessment catalogue.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .get<AssessmentCatalogue>('/api/v1/assessments/catalogue')
      .then((data) => {
        if (!active) return;
        setCatalogue(data);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(errorMessage(err, 'Unable to load the assessment catalogue.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="content-reveal">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="mtg-page-title">Assessments</h1>
          <p className="mtg-page-description">
            Verify your skills with short multiple-choice assessments. Each attempt has{' '}
            {catalogue?.questions_per_attempt ?? 3} questions, is scored on the server,
            and a score of {catalogue?.pass_threshold ?? 60}% or more passes. Passing
            marks that skill assessment-verified on your profile.
          </p>
        </div>
        <Button asChild variant="secondary">
          <Link to="/assessments/history">Attempt history</Link>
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

      {loading ? (
        <Loading>Loading assessments…</Loading>
      ) : catalogue && catalogue.skills.length > 0 ? (
        <>
          <p className="text-xs text-muted mb-4">
            {catalogue.skills.length} skill{catalogue.skills.length === 1 ? '' : 's'} with
            available questions. Choose a skill and difficulty to begin.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {catalogue.skills.map((skill) => (
              <AssessmentSkillCard key={skill.skill_id} skill={skill} />
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          title="No assessments available yet"
          description="Assessments appear here once the question bank contains enough questions for a skill."
        />
      )}
    </div>
  );
};
