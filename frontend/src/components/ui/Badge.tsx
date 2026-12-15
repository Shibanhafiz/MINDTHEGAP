import type { PropsWithChildren } from 'react';

type BadgeVariant =
  | 'matched'
  | 'partial'
  | 'missing'
  | 'unassessed'
  | 'repo'
  | 'assess'
  | 'strong'
  | 'moderate'
  | 'limited'
  | 'neutral'
  | 'accent';

const variants: Record<BadgeVariant, string> = {
  matched: 'mtg-badge-matched',
  partial: 'mtg-badge-partial',
  missing: 'mtg-badge-missing',
  unassessed: 'mtg-badge-neutral',
  repo: 'mtg-badge-accent',
  assess: 'mtg-badge-matched',
  strong: 'mtg-badge-matched',
  moderate: 'mtg-badge-partial',
  limited: 'mtg-badge-neutral',
  neutral: 'mtg-badge-neutral',
  accent: 'mtg-badge-accent',
};

interface BadgeProps extends PropsWithChildren {
  variant?: BadgeVariant;
  className?: string;
}

export const Badge = ({ children, variant = 'neutral', className }: BadgeProps) => (
  <span className={`mtg-badge ${variants[variant]} ${className}`}>
    {children}
  </span>
);

Badge.displayName = 'Badge';
