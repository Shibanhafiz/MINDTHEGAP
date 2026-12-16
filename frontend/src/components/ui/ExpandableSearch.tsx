import { useEffect, useId, useRef, useState } from 'react';
import { IconSearch, IconX } from './icons';

interface ExpandableSearchProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
  name?: string;
  /** Keep expanded when there is an active query. */
  defaultOpen?: boolean;
  className?: string;
}

/**
 * Compact search icon that expands into a labeled field. Preserves the
 * caller's filtering behaviour (controlled value) and supports keyboard use.
 */
export function ExpandableSearch({
  label,
  value,
  onChange,
  onClear,
  placeholder = 'Search?',
  name,
  defaultOpen,
  className = '',
}: ExpandableSearchProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(Boolean(defaultOpen || value));

  // If an external value is present (e.g. restored state), stay open.
  useEffect(() => {
    if (value) setOpen(true);
  }, [value]);

  const openAndFocus = () => {
    setOpen(true);
    // Focus after the input renders.
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleClear = () => {
    onChange('');
    onClear?.();
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (value) {
        handleClear();
      } else {
        e.stopPropagation();
        setOpen(false);
      }
    }
  };

  return (
    <div className={`relative min-w-0 ${className}`} data-expandable-search>
      {!open ? (
        <button
          type="button"
          onClick={openAndFocus}
          className="pressable inline-flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-ink-muted hover:bg-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          aria-label={`Open ${label.toLowerCase()}`}
          aria-expanded={false}
          aria-controls={id}
        >
          <IconSearch size={16} />
          <span>{label}</span>
        </button>
      ) : (
        <div className="relative content-reveal">
          <label htmlFor={id} className="sr-only">
            {label}
          </label>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
            <IconSearch size={16} />
          </span>
          <input
            ref={inputRef}
            id={id}
            name={name}
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              window.setTimeout(() => {
                const active = document.activeElement;
                const root = inputRef.current?.closest('[data-expandable-search]');
                if (!value && root && (!active || !root.contains(active))) {
                  setOpen(false);
                }
              }, 0);
            }}
            placeholder={placeholder}
            className="block w-full rounded-lg border border-border bg-white py-2 pl-9 pr-20 text-sm text-ink placeholder:text-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent"
          />
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
            {value && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface-secondary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label="Clear search"
              >
                <IconX size={14} />
              </button>
            )}
            {!value && (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-7 items-center justify-center rounded-md px-2 text-xs font-medium text-muted hover:bg-surface-secondary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label="Close search"
              >
                Close
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
