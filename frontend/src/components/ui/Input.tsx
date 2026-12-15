import type { InputHTMLAttributes } from 'react';
import { forwardRef, useId } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Visible label. Required so no input can ship without an accessible name. */
  label: string;
  error?: string;
  helper?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, helper, className, ...props }, ref) => {
    const generatedId = useId();
    const id = props.id ?? generatedId;
    const errorId = `${id}-error`;

    return (
      <div className="mb-4 min-w-0">
        {label && (
          <label htmlFor={id} className="mtg-label">
            {label}
          </label>
        )}
        <input
          {...props}
          id={id}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(error, helper, props['aria-describedby'], errorId, id + '-helper')}
          className={`mtg-input ${error ? 'border-error' : ''} ${className}`}
        />
        {error && (
          <p id={errorId} role="alert" className="mtg-field-error">
            {error}
          </p>
        )}
        {helper && !error && (
          <p id={`${id}-helper`} className="text-xs text-muted mt-1">
            {helper}
          </p>
        )}
      </div>
    );
  },
);

Input.displayName = 'Input';

interface TextareaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'size'> {
  /** Visible label. Required so no textarea can ship without an accessible name. */
  label: string;
  error?: string;
  helper?: string;
  rows?: number;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, helper, className, rows = 4, ...props }, ref) => {
    const generatedId = useId();
    const id = props.id ?? generatedId;
    const errorId = `${id}-error`;

    return (
      <div className="mb-4 min-w-0">
        {label && (
          <label htmlFor={id} className="mtg-label">
            {label}
          </label>
        )}
        <textarea
          {...props}
          id={id}
          ref={ref}
          rows={rows}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(error, helper, props['aria-describedby'], errorId, id + '-helper')}
          className={`mtg-input ${error ? 'border-error' : ''} ${className}`}
        />
        {error && (
          <p id={errorId} role="alert" className="mtg-field-error">
            {error}
          </p>
        )}
        {helper && !error && (
          <p id={`${id}-helper`} className="text-xs text-muted mt-1">
            {helper}
          </p>
        )}
      </div>
    );
  },
);

Textarea.displayName = 'Textarea';

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  /** Visible label. Required so no select can ship without an accessible name. */
  label: string;
  error?: string;
  helper?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, helper, className, ...props }, ref) => {
    const generatedId = useId();
    const id = props.id ?? generatedId;
    const errorId = `${id}-error`;

    return (
      <div className="mb-4 min-w-0">
        {label && (
          <label htmlFor={id} className="mtg-label">
            {label}
          </label>
        )}
        <select
          {...props}
          id={id}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(error, helper, props['aria-describedby'], errorId, id + '-helper')}
          className={`mtg-input ${error ? 'border-error' : ''} ${className}`}
        />
        {error && (
          <p id={errorId} role="alert" className="mtg-field-error">
            {error}
          </p>
        )}
        {helper && !error && (
          <p id={`${id}-helper`} className="text-xs text-muted mt-1">
            {helper}
          </p>
        )}
      </div>
    );
  },
);

Select.displayName = 'Select';


function describedBy(
  error?: string,
  helper?: string,
  caller?: string | undefined,
  errorId?: string,
  helperId?: string,
): string | undefined {
  const ids = [
    caller,
    error ? errorId : null,
    helper && !error ? helperId : null,
  ].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}
