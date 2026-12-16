import { useEffect, useId, useRef, useState } from 'react';

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
  /** Visually hide label but keep it accessible. */
  labelHidden?: boolean;
}

/** Accessible switch with a subtle squash/stretch knob motion. */
export function Toggle({ checked, onChange, label, disabled, className = '', labelHidden }: ToggleProps) {
  const id = useId();
  const prev = useRef(checked);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    if (prev.current === checked) return;
    prev.current = checked;
    setMoving(true);
    const t = window.setTimeout(() => setMoving(false), 220);
    return () => window.clearTimeout(t);
  }, [checked]);

  return (
    <label
      htmlFor={id}
      className={`inline-flex items-center gap-3 text-sm text-ink-muted ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'} ${className}`}
    >
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={labelHidden ? label : undefined}
        disabled={disabled}
        onClick={() => { if (!disabled) onChange(!checked); }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onChange(!checked);
          }
        }}
        className={`toggle-track relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-[background-color,border-color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
          checked ? 'bg-accent border-accent' : 'bg-surface-tertiary border-border'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block transition-transform duration-200 ease-out ${checked ? 'translate-x-6' : 'translate-x-1'}`}
        >
          <span
            data-moving={moving ? 'true' : 'false'}
            className="toggle-knob block h-5 w-5 rounded-full bg-white shadow-sm"
          />
        </span>
      </button>
      <span className={labelHidden ? 'sr-only' : ''}>{label}</span>
    </label>
  );
}
