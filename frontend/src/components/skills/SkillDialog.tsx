import { useEffect, useState } from 'react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import type {
  AcquisitionSource,
  CatalogueResponse,
  ProficiencyLevel,
  SkillCreateInput,
  SkillUpdateInput,
  UserSkill,
} from '../../types/skills';
import { ACQUISITION_SOURCES, PROFICIENCY_LEVELS } from '../../types/skills';

interface SkillDialogProps {
  skill: UserSkill | null;
  catalogue: CatalogueResponse | null;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (payload: SkillCreateInput | SkillUpdateInput) => void;
}

const selectClass =
  'block w-full border border-slate-300 rounded-md px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500';

export function SkillDialog({
  skill,
  catalogue,
  saving,
  error,
  onClose,
  onSubmit,
}: SkillDialogProps) {
  const [skillId, setSkillId] = useState('');
  const [proficiency, setProficiency] = useState<ProficiencyLevel>('beginner');
  const [source, setSource] = useState<AcquisitionSource>('self_learning');
  const [years, setYears] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    setSkillId(skill?.skill_id ?? '');
    setProficiency(skill?.proficiency_level ?? 'beginner');
    setSource(skill?.acquisition_source ?? 'self_learning');
    setYears(
      skill?.years_of_experience === null || skill?.years_of_experience === undefined
        ? ''
        : String(skill.years_of_experience),
    );
    setEvidenceUrl(skill?.evidence_url ?? '');
    setNotes(skill?.notes ?? '');
    setValidationError('');
  }, [skill]);

  const selectedSkill = catalogue?.skills.find((item) => item.id === skillId);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setValidationError('');

    if (!skill && !skillId) {
      setValidationError('Choose a skill from the catalogue.');
      return;
    }
    if (years && (!/^\d+(\.\d)?$/.test(years) || Number(years) > 60)) {
      setValidationError('Experience must be a number between 0 and 60.');
      return;
    }
    if (evidenceUrl.trim()) {
      let parsed: URL;
      try {
        parsed = new URL(evidenceUrl.trim());
      } catch {
        setValidationError('Evidence URL must be a valid http or https URL.');
        return;
      }
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        setValidationError('Evidence URL must be a valid http or https URL.');
        return;
      }
    }

    const common: SkillUpdateInput = {
      proficiency_level: proficiency,
      acquisition_source: source,
      years_of_experience: years ? Number(years) : null,
      evidence_url: evidenceUrl.trim() || null,
      notes: notes.trim() || null,
    };

    onSubmit(skill ? common : { skill_id: skillId, ...common });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="skill-dialog-title"
        className="w-full max-w-lg bg-white border border-slate-200 rounded-md p-6 shadow-sm max-h-[90vh] overflow-y-auto"
      >
        <h2 id="skill-dialog-title" className="text-xl font-bold text-slate-900 mb-1">
          {skill ? 'Edit skill' : 'Add skill'}
        </h2>
        <p className="text-sm text-slate-600 mb-6">
          {skill ? 'Update how you demonstrate this skill.' : 'Select a catalogue skill to record.'}
        </p>

        {(validationError || error) && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-md p-3 mb-4">
            {validationError || error}
          </p>
        )}

        <form onSubmit={handleSubmit} noValidate>
          {!skill && (
            <div className="mb-4">
              <label htmlFor="skill-select" className="block text-sm font-medium text-slate-700 mb-1">
                Skill
              </label>
              <select
                id="skill-select"
                className={selectClass}
                value={skillId}
                onChange={(event) => setSkillId(event.target.value)}
                disabled={saving}
              >
                <option value="">Select a skill…</option>
                {catalogue?.skills.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.category_name ? ` — ${item.category_name}` : ''}
                  </option>
                ))}
              </select>
              {selectedSkill?.description && (
                <p className="text-xs text-slate-500 mt-1">{selectedSkill.description}</p>
              )}
            </div>
          )}

          {skill && (
            <div className="mb-4">
              <p className="text-sm font-medium text-slate-700">Skill</p>
              <p className="text-slate-900">{skill.skill_name}</p>
            </div>
          )}

          <div className="mb-4">
            <label htmlFor="proficiency-select" className="block text-sm font-medium text-slate-700 mb-1">
              Proficiency level
            </label>
            <select
              id="proficiency-select"
              className={selectClass}
              value={proficiency}
              onChange={(event) => setProficiency(event.target.value as ProficiencyLevel)}
              disabled={saving}
            >
              {PROFICIENCY_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level.charAt(0).toUpperCase() + level.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-4">
            <label htmlFor="source-select" className="block text-sm font-medium text-slate-700 mb-1">
              How did you acquire it?
            </label>
            <select
              id="source-select"
              className={selectClass}
              value={source}
              onChange={(event) => setSource(event.target.value as AcquisitionSource)}
              disabled={saving}
            >
              {ACQUISITION_SOURCES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Years of experience (optional)"
            type="number"
            min="0"
            max="60"
            step="0.5"
            value={years}
            onChange={(event) => setYears(event.target.value)}
            disabled={saving}
          />
          <Input
            label="Evidence URL (optional)"
            type="url"
            value={evidenceUrl}
            onChange={(event) => setEvidenceUrl(event.target.value)}
            placeholder="https://…"
            disabled={saving}
          />
          <Input
            label="Notes (optional)"
            type="text"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            disabled={saving}
          />

          <div className="flex gap-3 mt-6">
            <Button type="submit" variant="primary" disabled={saving} className="w-full">
              {saving ? 'Saving…' : skill ? 'Save changes' : 'Add skill'}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
