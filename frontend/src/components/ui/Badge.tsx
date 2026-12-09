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
  | 'limited';

const variants: Record<BadgeVariant, string> = {
  matched: 'bg-green-100 text-green-700',
  partial: 'bg-amber-100 text-amber-700',
  missing: 'bg-red-100 text-red-700',
  unassessed: 'bg-slate-100 text-slate-600',
  repo: 'bg-indigo-100 text-indigo-700',
  assess: 'bg-green-100 text-green-700',
  strong: 'bg-green-100 text-green-700',
  moderate: 'bg-amber-100 text-amber-700',
  limited: 'bg-slate-100 text-slate-600',
};

interface BadgeProps extends PropsWithChildren {
  variant?: BadgeVariant;
  className?: string;
}

export const Badge = ({ children, variant = 'unassessed', className }: BadgeProps) => (
  <span
    className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium ${variants[variant]} ${className}`}
  >
    {children}
  </span>
);
