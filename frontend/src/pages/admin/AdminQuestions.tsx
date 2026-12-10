import { useEffect, useId, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Loading } from '../../components/ui/Loading';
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
  const [catalog, setCatalog] = useState<CatalogueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    if (!skillId) return setFormError('Select a skill.');
    if (questionText.trim().length < 5) return setFormError('Question text is too short.');
    if (explanation.trim().length < 1) return setFormError('Explanation is required.');
    if (cleanOptions.length < 2) return setFormError('Provide at least two options.');
    if (cleanOptions.filter(o => o.is_correct).length !== 1) return setFormError('Mark exactly one correct option.');
    setSaving(true);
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
        setItems((cur) => [created, ...cur]);
      }
      reset();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save question.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (q: AdminQuestion) => {
    try {
      const updated = await api.patch<AdminQuestion>(`/api/v1/admin/assessment-questions/${q.id}`, { is_active: !q.is_active });
      setItems((cur) => cur.map((x) => x.id === updated.id ? updated : x));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update question.');
    }
  };

  const allSkills = (catalog?.skills || []).map(s => ({ ...s, category: s.category_name || '' }));

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Assessment question bank</h1>
        <p className="text-sm text-slate-600 mt-1">Manage assessment questions. Questions with attempt answers can only be activated or deactivated.</p>
      </div>

      <Card className="mb-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">{editingId ? 'Edit question' : 'Create question'}</h2>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={skillSelectId} className="block text-sm font-medium text-slate-700 mb-1.5">Skill</label>
              <select id={skillSelectId} className="block w-full border border-slate-300 rounded-md px-3 py-2 text-slate-900 bg-white" value={skillId} onChange={(e) => setSkillId(e.target.value)} disabled={!!editingId}>
                <option value="">Select skill</option>
                {allSkills.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.category})</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={difficultyId} className="block text-sm font-medium text-slate-700 mb-1.5">Difficulty</label>
              <select id={difficultyId} className="block w-full border border-slate-300 rounded-md px-3 py-2 text-slate-900 bg-white" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor={questionId} className="block text-sm font-medium text-slate-700 mb-1.5">Question</label>
            <textarea id={questionId} className="block w-full border border-slate-300 rounded-md px-3 py-2 text-slate-900 min-h-[90px]" value={questionText} onChange={(e) => setQuestionText(e.target.value)} />
          </div>
          <div>
            <label htmlFor={explanationId} className="block text-sm font-medium text-slate-700 mb-1.5">Explanation</label>
            <textarea id={explanationId} className="block w-full border border-slate-300 rounded-md px-3 py-2 text-slate-900 min-h-[70px]" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
          </div>
          <div className="space-y-3">
            <p className="text-sm font-medium text-slate-700">Options (mark the correct one)</p>
            {options.map((opt, i) => (
              <div key={i} className="flex gap-3 items-center">
                <input type="radio" name="correct-option" checked={opt.is_correct} onChange={() => setCorrect(i)} aria-label={`Option ${i + 1} correct`} />
                <input className="flex-1 border border-slate-300 rounded-md px-3 py-2 text-slate-900" value={opt.option_text} onChange={(e) => setOption(i, { option_text: e.target.value })} placeholder={`Option ${i + 1}`} />
              </div>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active
          </label>
          {formError && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-md p-3">{formError}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update question' : 'Create question'}</Button>
            {editingId && <Button type="button" variant="secondary" onClick={reset}>Cancel</Button>}
          </div>
        </form>
      </Card>

      {error && <div className="mb-4 bg-red-50 border border-red-100 text-red-800 rounded-md p-4 text-sm">{error}</div>}
      {loading ? <Loading>Loading questions...</Loading> : (
        <div className="space-y-3">
          {items.map((q) => (
            <Card key={q.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
                <div>
                  <div className="flex flex-wrap gap-2 items-center mb-1">
                    <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">{q.skill_name}</span>
                    <span className="text-xs font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">{q.difficulty}</span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded ${q.is_active ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}`}>{q.is_active ? 'Active' : 'Inactive'}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-900">{q.question_text}</p>
                  <p className="text-xs text-slate-500 mt-1">{q.options.length} options</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button variant="secondary" onClick={() => startEdit(q)}>Edit</Button>
                  <Button variant="secondary" onClick={() => void toggleActive(q)}>{q.is_active ? 'Deactivate' : 'Activate'}</Button>
                </div>
              </div>
            </Card>
          ))}
          {items.length === 0 && <Card><p className="text-sm text-slate-500">No questions found.</p></Card>}
        </div>
      )}
    </div>
  );
};
