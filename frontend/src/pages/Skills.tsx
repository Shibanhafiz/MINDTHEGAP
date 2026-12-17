import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { Loading } from '../components/ui/Loading';
import { SkillCard } from '../components/skills/SkillCard';
import { SkillDialog } from '../components/skills/SkillDialog';
import { SkillsSummary } from '../components/skills/SkillsSummary';
import { api } from '../lib/api';
import { errorMessage } from '../lib/format';
import type {
  CatalogueResponse,
  ProficiencyLevel,
  SkillCreateInput,
  SkillSummary,
  SkillUpdateInput,
  UserSkill,
} from '../types/skills';
import { PROFICIENCY_LEVELS } from '../types/skills';
import type {
  AttemptHistory,
  AttemptHistoryItem,
} from '../types/assessments';

const selectClass =
  'block w-full border border-border rounded-md px-3 py-2 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent';

const emptySummary: SkillSummary = {
  total: 0,
  beginner: 0,
  intermediate: 0,
  advanced: 0,
  by_category: {},
};

export const Skills = () => {
  const [catalogue, setCatalogue] = useState<CatalogueResponse | null>(null);
  const [skills, setSkills] = useState<UserSkill[]>([]);
  const [summary, setSummary] = useState<SkillSummary>(emptySummary);
  const [latestAssessments, setLatestAssessments] = useState<
    Record<string, AttemptHistoryItem>
  >({});
  const [passThreshold, setPassThreshold] = useState(60);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [proficiency, setProficiency] = useState<ProficiencyLevel | ''>('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<UserSkill | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [success, setSuccess] = useState('');

  const loadSkills = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (category) params.set('category', category);
    if (proficiency) params.set('proficiency', proficiency);
    const query = params.toString() ? `?${params.toString()}` : '';
    try {
      const [rows, stats] = await Promise.all([
        api.get<UserSkill[]>(`/api/v1/skills${query}${query ? '&' : '?'}limit=200`),
        api.get<SkillSummary>('/api/v1/skills/summary'),
      ]);
      setSkills(rows);
      setSummary(stats);
    } catch (err) {
      setError(errorMessage(err, 'Unable to load your skills.'));
    } finally {
      setLoading(false);
    }
  }, [search, category, proficiency]);

  useEffect(() => {
    let active = true;
    api
      .get<CatalogueResponse>('/api/v1/skills/catalogue')
      .then((data) => {
        if (active) setCatalogue(data);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, 'Unable to load the skill catalogue.'));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void loadSkills();
  }, [loadSkills]);

  useEffect(() => {
    let active = true;
    api
      .get<AttemptHistory>('/api/v1/assessments/attempts?limit=50')
      .then((data) => {
        if (!active) return;
        const latest: Record<string, AttemptHistoryItem> = {};
        for (const item of data.items) {
          if (item.status === 'submitted' && !latest[item.skill_id]) {
            latest[item.skill_id] = item;
          }
        }
        setLatestAssessments(latest);
        if (typeof data.pass_threshold === 'number') {
          setPassThreshold(data.pass_threshold);
        }
      })
      .catch(() => {
        // Assessment results are supplementary; never break the Skills page.
      });
    return () => {
      active = false;
    };
  }, []);

  const openAdd = () => {
    setEditing(null);
    setActionError('');
    setSuccess('');
    setDialogOpen(true);
  };

  const openEdit = (skill: UserSkill) => {
    setEditing(skill);
    setActionError('');
    setSuccess('');
    setDialogOpen(true);
  };

  const submit = async (payload: SkillCreateInput | SkillUpdateInput) => {
    setSaving(true);
    setActionError('');
    try {
      if (editing) {
        await api.patch(`/api/v1/skills/${editing.id}`, payload);
        setSuccess('Skill updated.');
      } else {
        await api.post('/api/v1/skills', payload);
        setSuccess('Skill added.');
      }
      setDialogOpen(false);
      setEditing(null);
      await loadSkills();
    } catch (err) {
      setActionError(errorMessage(err, 'Unable to save this skill.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (skill: UserSkill) => {
    setActionError('');
    try {
      await api.delete(`/api/v1/skills/${skill.id}`);
      setSuccess('Skill removed.');
      await loadSkills();
    } catch (err) {
      setActionError(errorMessage(err, 'Unable to delete this skill.'));
    }
  };

  const clearFilters = () => {
    setSearch('');
    setCategory('');
    setProficiency('');
  };

  return (
    <div className="content-reveal">
      <div className="flex items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="mtg-page-title">My Skills</h1>
          <p className="text-sm text-muted mt-1">
            Record the technical skills you have and how you acquired them. Passing an
            assessment adds an assessment-verified record without overwriting your
            self-declared details.
          </p>
        </div>
        <Button variant="primary" onClick={openAdd}>
          Add skill
        </Button>
      </div>

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">
          <span>{error}</span>
          <Button variant="secondary" onClick={() => void loadSkills()}>
            Retry
          </Button>
        </div>
      )}
      {success && (
        <p role="status" className="mb-4 text-sm text-success bg-success-light border border-success/20 rounded-lg p-3">
          {success}
        </p>
      )}
      {actionError && !dialogOpen && (
        <p role="alert" className="mb-4 text-sm text-error bg-error-light border border-error/20 rounded-lg p-3">
          {actionError}
        </p>
      )}

      <>
        <SkillsSummary summary={summary} />

        <Card className="mb-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                label="Search skills"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name"
              />
              <div>
                <label htmlFor="category-filter" className="block text-sm font-medium text-ink-muted mb-1.5">
                  Category
                </label>
                <select
                  id="category-filter"
                  className={selectClass}
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="">All categories</option>
                  {catalogue?.categories.map((item) => (
                    <option key={item.id} value={item.name}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="proficiency-filter" className="block text-sm font-medium text-ink-muted mb-1.5">
                  Proficiency
                </label>
                <select
                  id="proficiency-filter"
                  className={selectClass}
                  value={proficiency}
                  onChange={(event) => setProficiency(event.target.value as ProficiencyLevel | '')}
                >
                  <option value="">All levels</option>
                  {PROFICIENCY_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {level.charAt(0).toUpperCase() + level.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
        </Card>

        {!loading && skills.length >= 200 && (
          <p role="note" className="mb-4 text-xs text-muted">
            Showing the first 200 matching skills. Narrow your filters for more specific results.
          </p>
        )}

        {loading ? (
          <Loading>Loading skills…</Loading>
        ) : skills.length === 0 ? (
            <Card>
              <EmptyState
                title={summary.total === 0 ? 'No skills yet' : 'No matching skills'}
                description={
                  summary.total === 0
                    ? 'Add a skill from the catalogue to start building your profile.'
                    : 'Try changing or clearing your filters.'
                }
                action={
                  summary.total === 0 ? (
                    <Button variant="primary" onClick={openAdd}>
                      Add skill
                    </Button>
                  ) : (
                    <Button variant="secondary" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  )
                }
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {skills.map((skill) => (
                <SkillCard
                  key={skill.id}
                  skill={skill}
                  assessment={latestAssessments[skill.skill_id]}
                  passThreshold={passThreshold}
                  onEdit={openEdit}
                  onDelete={(item) => void remove(item)}
                />
              ))}
            </div>
          )}
      </>

      {dialogOpen && (
        <SkillDialog
          skill={editing}
          catalogue={catalogue}
          saving={saving}
          error={actionError}
          onClose={() => {
            setDialogOpen(false);
            setEditing(null);
            setActionError('');
          }}
          onSubmit={(payload) => void submit(payload)}
        />
      )}
    </div>
  );
};
