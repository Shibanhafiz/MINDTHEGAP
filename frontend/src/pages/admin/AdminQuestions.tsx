import { useEffect, useId, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Loading } from '../../components/ui/Loading';
import { Toggle } from '../../components/ui/Toggle';
import { ApiError, api } from '../../lib/api';
import type { AdminQuestion, AdminQuestionList, QuestionOption } from '../../types/admin';

interface CatalogueSkill { id: string; name: string; category_name?: string | null; }
interface CatalogueResponse { categories: { id: string; name: string }[]; skills: CatalogueSkill[]; }

type Difficulty = 'beginner' | 'intermediate' | 'advanced';
const emptyOptions = (): QuestionOption[] => [
  { option_text: '', display_order: 1, is_correct: true },
  { option_text: '', display_order: 2, is_correct: false },
  { option_text: '', display_order: 3, is_correct: false },
  { option_text: '', display_order: 4, is_correct: false },
];

export const AdminQuestions = () => {
  const skillSelectId = useId();
  const difficultyId = useId();
  const questionId = useId();
  const explanationId = useId();
  const [items, setItems] = useState<AdminQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [catalog, setCatalog] = useState<CatalogueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [announcement, setAnnouncement] = useState('');

  const [skillId, setSkillId] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('beginner');
  const [explanation, setExplanation] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [options, setOptions] = useState<QuestionOption[]>(emptyOptions());

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get<AdminQuestionList>('/api/v1/admin/assessment-questions?limit=100'),
      api.get<CatalogueResponse>('/api/v1/skills/catalogue'),
    ])
      .then(([q, cats]) => {
        if (!active) return;
        setItems(q.items);
        setTotal(q.total);
        setCatalog(cats);
        const first = cats.skills[0];
        if (first) setSkillId((current) => current || first.id);
        setError('');
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load questions.');
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const reset = () => {
    setEditingId(null); setQuestionText(''); setExplanation(''); setDifficulty('beginner'); setIsActive(true); setOptions(emptyOptions()); setFormError('');
  };

  const startEdit = (q: AdminQuestion) => {
    setEditingId(q.id);
    setSkillId(q.skill_id);
    setQuestionText(q.question_text);
    setDifficulty(q.difficulty);
    setExplanation(q.explanation);
    setIsActive(q.is_active);
    setOptions(q.options.map(o => ({ id: o.id, option_text: o.option_text, display_order: o.display_order, is_correct: o.is_correct })));
    setFormError('');
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const setOption = (index: number, patch: Partial<QuestionOption>) => {
    setOptions((cur) => cur.map((o, i) => i === index ? { ...o, ...patch } : o));
  };
  const setCorrect = (index: number) => {
    setOptions((cur) => cur.map((o, i) => ({ ...o, is_correct: i === index })));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanOptions = options.map((o, i) => ({ option_text: o.option_text.trim(), display_order: i + 1, is_correct: o.is_correct })).filter(o => o.option_text);
    const invalid = !skillId
      ? skillSelectId
      : questionText.trim().length < 5
        ? questionId
        : explanation.trim().length < 1
          ? explanationId
          : null;
    if (!skillId) setFormError('Select a skill.');
    else if (questionText.trim().length < 5) setFormError('Question text must be at least 5 characters.');
    else if (explanation.trim().length < 1) setFormError('Explanation is required.');
    else if (cleanOptions.length < 2) setFormError('Provide at least 2 options.');
    else if (cleanOptions.filter(o => o.is_correct).length !== 1) setFormError('Mark exactly 1 correct option.');
    if (invalid || !skillId || questionText.trim().length < 5 || explanation.trim().length < 1 || cleanOptions.length < 2 || cleanOptions.filter(o => o.is_correct).length !== 1) {
      if (invalid) document.getElementById(invalid)?.focus();
      return;
    }
    setSaving(true);
    setAnnouncement('');
    try {
      if (editingId) {
        const updated = await api.patch<AdminQuestion>(`/api/v1/admin/assessment-questions/${editingId}`, {
          question_text: questionText.trim(), difficulty, explanation: explanation.trim(), is_active: isActive, options: cleanOptions,
        });
        setItems((cur) => cur.map((x) => x.id === updated.id ? updated : x));
      } else {
        const created = await api.post<AdminQuestion>('/api/v1/admin/assessment-questions', {
          skill_id: skillId, question_text: questionText.trim(), difficulty, explanation: explanation.trim(), is_active: isActive, options: cleanOptions,
        });
        setItems((cur) => [created, ...cur].slice(0, 100));
        setTotal((cur) => cur + 1);
      }
      reset();
      setAnnouncement(editingId ? 'Question updated.' : 'Question created.');
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save question.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (q: AdminQuestion) => {
    if (busyId) return;
    setBusyId(q.id); setError(''); setAnnouncement('');
    try {
      const updated = await api.patch<AdminQuestion>(`/api/v1/admin/assessment-questions/${q.id}`, { is_active: !q.is_active });
      setItems((cur) => cur.map((x) => x.id === updated.id ? updated : x));
      setAnnouncement(`${updated.skill_name} question is now ${updated.is_active ? 'active' : 'inactive'}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update question.');
    } finally {
      setBusyId(null);
    }
  };

  const allSkills = (catalog?.skills || []).map(s => ({ ...s, category: s.category_name || '' }));

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">Assessment question bank</h1>
        <p className="text-sm text-muted mt-1">Manage assessment questions. Questions with attempt answers can only be activated or deactivated.</p>
      </div>

      <Card className="mb-6 glass-peach" material="glass">
        <h2 className="text-lg font-semibold text-ink mb-4">{editingId ? 'Edit question' : 'Create question'}</h2>
        <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={skillSelectId} className="block text-sm font-medium text-ink-muted mb-1.5">Skill</label>
              <select id={skillSelectId} name="skill_id" className="block w-full border border-border rounded-lg px-3 py-2 text-ink bg-white" value={skillId} onChange={(e) => setSkillId(e.target.value)} disabled={!!editingId}>
                <option value="">Select skill</option>
                {allSkills.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.category})</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={difficultyId} className="block text-sm font-medium text-ink-muted mb-1.5">Difficulty</label>
              <select id={difficultyId} name="difficulty" className="block w-full border border-border rounded-lg px-3 py-2 text-ink bg-white" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor={questionId} className="block text-sm font-medium text-ink-muted mb-1.5">Question</label>
            <textarea id={questionId} name="question_text" className="block w-full border border-border rounded-lg px-3 py-2 text-ink min-h-[90px]" value={questionText} onChange={(e) => setQuestionText(e.target.value)} />
          </div>
          <div>
            <label htmlFor={explanationId} className="block text-sm font-medium text-ink-muted mb-1.5">Explanation</label>
            <textarea id={explanationId} name="explanation" className="block w-full border border-border rounded-lg px-3 py-2 text-ink min-h-[70px]" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
          </div>
          <div className="space-y-3">
            <div className="flex gap-3 items-center text-xs font-medium text-muted">
              <span aria-hidden="true" className="w-4 shrink-0" />
              <span className="flex-1">Option text</span>
              <span>Correct answer</span>
            </div>
            {options.map((opt, i) => (
              <div key={i} className="flex gap-3 items-center">
                <input type="radio" name="correct-option" checked={opt.is_correct} onChange={() => setCorrect(i)} aria-label={`Option ${i + 1} correct`} className="h-4 w-4 shrink-0 accent-accent" />
                <input aria-label={`Option ${i + 1} text`} name={`option_${i}`} className="flex-1 min-w-0 border border-border rounded-lg px-3 py-2 text-ink" value={opt.option_text} onChange={(e) => setOption(i, { option_text: e.target.value })} placeholder={`Option ${i + 1}`} />
              </div>
            ))}
          </div>
          <Toggle checked={isActive} onChange={setIsActive} label="Active" />
          {formError && <p role="alert" className="text-sm text-error bg-error-light border border-error/20 rounded-lg p-3">{formError}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Update question' : 'Create question'}</Button>
            {editingId && <Button type="button" variant="secondary" onClick={reset}>Cancel</Button>}
          </div>
        </form>
      </Card>

      {error && <div role="alert" className="mb-4 bg-error-light border border-error/20 text-error rounded-lg p-4 text-sm">{error}</div>}
      {loading ? <Loading>Loading questions…</Loading> : (
        <div className="space-y-3">
          {total > items.length && (
            <p role="note" className="text-xs text-muted mb-4">
              Showing the first {items.length} of {total} results; more records exist beyond the current limit.
            </p>
          )}
          {items.map((q) => (
            <Card key={q.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
                <div>
                  <div className="flex flex-wrap gap-2 items-center mb-1">
                    <span className="text-xs font-medium px-2 py-0.5 rounded bg-surface-tertiary text-ink-muted">{q.skill_name}</span>
                    <span className="text-xs font-medium px-2 py-0.5 rounded bg-indigo-50 text-accent-hover">{q.difficulty}</span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded ${q.is_active ? 'bg-green-50 text-success' : 'bg-surface-tertiary text-muted'}`}>{q.is_active ? 'Active' : 'Inactive'}</span>
                  </div>
                  <p className="text-sm font-medium text-ink">{q.question_text}</p>
                  <p className="text-xs text-muted mt-1">{q.options.length} options</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button variant="secondary" onClick={() => startEdit(q)} disabled={busyId === q.id}>Edit</Button>
                  <Button variant="secondary" loading={busyId === q.id} disabled={busyId === q.id} onClick={() => void toggleActive(q)}>{q.is_active ? 'Deactivate' : 'Activate'}</Button>
                </div>
              </div>
            </Card>
          ))}
          {items.length === 0 && <Card><EmptyState title="No questions found" /></Card>}
        </div>
      )}
    </div>
  );
};
