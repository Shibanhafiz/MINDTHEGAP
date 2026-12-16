import type { ButtonHTMLAttributes } from 'react';
import { forwardRef } from 'react';
import { Slot } from '@radix-ui/react-slot';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  asChild?: boolean;
  /** Shows a small inline spinner and disables the button (real async work only). */
  loading?: boolean;
}

const base = 'pressable inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-200 disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-0';

const variants: Record<string, string> = {
  primary: `${base} bg-accent text-white hover:bg-accent-hover focus-visible:ring-accent`,
  secondary: `${base} bg-white border border-border text-ink hover:bg-surface-secondary focus-visible:ring-accent`,
  ghost: `${base} text-ink-muted hover:bg-surface-secondary hover:text-ink focus-visible:ring-accent`,
  danger: `${base} text-error bg-error-light hover:bg-error hover:text-white focus-visible:bg-error focus-visible:text-white focus-visible:ring-error`,
  success: `${base} text-success bg-success-light hover:bg-success hover:text-white focus-visible:bg-success focus-visible:text-white focus-visible:ring-success`,
};

const sizes: Record<string, string> = {
  sm: 'px-3 py-1.5',
  md: 'px-4 py-2.5',
  lg: 'px-5 py-3',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', disabled, asChild, loading, children, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    const isDisabled = disabled || loading;
    return (
      <Comp
        ref={ref}
        className={`${variants[variant]} ${sizes[size]} ${className ?? ''}`}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading ? (
          <>
            <span
              aria-hidden="true"
              className="inline-block h-4 w-4 shrink-0 rounded-full border-2 border-current/30 border-t-current animate-spin"
            />
            <span>{children}</span>
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
);

Button.displayName = 'Button';

export function IconButton({ variant = 'ghost', size = 'md', ...props }: ButtonProps & { 'aria-label'?: string }) {
  return <Button variant={variant} size={size} className="p-2.5" {...props} />;
}

IconButton.displayName = 'IconButton';
