import type { PropsWithChildren } from 'react';

interface EmptyStateProps extends PropsWithChildren {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  /** Heading level. Empty states sit directly under the page h1, so h2 by default. */
  headingLevel?: 'h2' | 'h3';
}

export const EmptyState = ({
  title,
  description,
  action,
  children,
  icon,
  headingLevel = 'h2',
}: EmptyStateProps) => {
  const Heading = headingLevel;
  return (
    <div className="mtg-empty-state">
      {icon && <div className="mb-4 text-muted">{icon}</div>}
      {title && <Heading className="text-lg font-semibold text-ink mb-2">{title}</Heading>}
      {description && (
        <p className="text-sm text-muted mt-1 max-w-xs">{description}</p>
      )}
      {action && <div className="mt-6">{action}</div>}
      {children}
    </div>
  );
};

EmptyState.displayName = 'EmptyState';
