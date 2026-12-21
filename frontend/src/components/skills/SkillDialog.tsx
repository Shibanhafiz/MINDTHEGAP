import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  'mtg-input';

export function SkillDialog({
  skill,
  catalogue,
  saving,
  error,
  onClose,
  onSubmit,
}: SkillDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const [skillId, setSkillId] = useState('');
  const [proficiency, setProficiency] = useState<ProficiencyLevel>('beginner');
  const [source, setSource] = useState<AcquisitionSource>('self_learning');
  const [years, setYears] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // accessibility: ESC + focus management + restore + scroll lock
  const onCloseRef = useRef(onClose);
  const previousOverflow = useRef('');
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const container = dialogRef.current;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    previouslyFocused.current = document.activeElement as HTMLElement | null;
    previousOverflow.current = document.body.style.overflow;
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => {
      // Focus the dialog itself: focusing a field pops the on-screen keyboard.
      container?.focus();
    });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow.current;
      previouslyFocused.current?.focus();
    };
  }, []);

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
    setFieldErrors({});
  }, [skill]);

  const selectedSkill = catalogue?.skills.find((item) => item.id === skillId);

  const trapTab = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return;
    const container = dialogRef.current;
    if (!container) return;
    const nodes = Array.from(
      container.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1);
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const activeEl = document.activeElement as HTMLElement | null;
    if (!activeEl || !container.contains(activeEl)) {
      e.preventDefault(); first.focus();
    } else if (e.shiftKey && activeEl === first) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && activeEl === last) {
      e.preventDefault(); first.focus();
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (!skill && !skillId) {
      nextErrors.skill_id = 'Choose a skill from the catalogue.';
    }
    if (years && (!/^\d+(\.\d)?$/.test(years) || Number(years) > 60)) {
      nextErrors.years_of_experience = 'Experience must be a number between 0 and 60.';
    }
    if (evidenceUrl.trim()) {
      let parsed: URL | null = null;
      try {
        parsed = new URL(evidenceUrl.trim());
      } catch {
        parsed = null;
      }
      if (!parsed || !['http:', 'https:'].includes(parsed.protocol)) {
        nextErrors.evidence_url = 'Evidence URL must be a valid http or https URL.';
      }
    }

    setFieldErrors(nextErrors);
    const firstInvalid = Object.keys(nextErrors)[0];
    if (firstInvalid) {
      requestAnimationFrame(() => {
        dialogRef.current
          ?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)
          ?.focus();
      });
      return;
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

  return createPortal(
    <div className="glass-backdrop-anim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 backdrop-blur-sm p-4">
      <div className="contents">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby="skill-dialog-title"
        aria-describedby="skill-dialog-description"
        onKeyDown={trapTab}
        className="glass-dialog glass-dialog-anim w-full max-w-lg rounded-2xl max-h-[90vh] overflow-y-auto"
      >
        <h2 id="skill-dialog-title" className="text-xl font-semibold text-ink mb-1">
          {skill ? 'Edit skill' : 'Add skill'}
        </h2>
        <p id="skill-dialog-description" className="text-sm text-muted mb-6">
          {skill ? 'Update how you demonstrate this skill.' : 'Select a catalogue skill to record.'}
        </p>

        <p
          id="skill-form-error"
          role="alert"
          className={
            error
              ? 'text-sm text-error bg-error-light border border-error/20 rounded-lg p-3 mb-4'
              : 'sr-only'
          }
        >
          {error}
        </p>

        <form onSubmit={handleSubmit} noValidate>
          {!skill && (
            <div className="mb-4">
              <label htmlFor="skill-select" className="mtg-label">
                Skill
              </label>
              <select
                id="skill-select"
                name="skill_id"
                aria-invalid={fieldErrors.skill_id ? true : undefined}
                aria-describedby={fieldErrors.skill_id ? 'skill-select-error' : 'skill-form-error'}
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
              {fieldErrors.skill_id && (
                <p id="skill-select-error" role="alert" className="mtg-field-error">
                  {fieldErrors.skill_id}
                </p>
              )}
              {selectedSkill?.description && (
                <p className="text-xs text-muted mt-1">{selectedSkill.description}</p>
              )}
            </div>
          )}

          {skill && (
            <div className="mb-4">
              <p className="text-sm font-medium text-ink-muted">Skill</p>
              <p className="text-ink">{skill.skill_name}</p>
            </div>
          )}

          <div className="mb-4">
            <label htmlFor="proficiency-select" className="mtg-label">
              Proficiency level
            </label>
            <select
              id="proficiency-select"
              name="proficiency_level"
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
            <label htmlFor="source-select" className="mtg-label">
              How did you acquire it?
            </label>
            <select
              id="source-select"
              name="acquisition_source"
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
            name="years_of_experience"
            error={fieldErrors.years_of_experience}
            aria-describedby="skill-form-error"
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
            name="evidence_url"
            error={fieldErrors.evidence_url}
            aria-describedby="skill-form-error"
            type="url"
            value={evidenceUrl}
            onChange={(event) => setEvidenceUrl(event.target.value)}
            placeholder="https://…"
            disabled={saving}
          />
          <Input
            label="Notes (optional)"
            name="notes"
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
    </div>,
    document.body,
  );
}
