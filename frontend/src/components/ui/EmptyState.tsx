import type { PropsWithChildren } from 'react';

interface EmptyStateProps extends PropsWithChildren {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}

export const EmptyState = ({
  title,
  description,
  action,
  children,
}: EmptyStateProps) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6">
    {children}
    {title && <h3 className="text-lg font-medium text-slate-900 mt-4">{title}</h3>}
    {description && (
      <p className="text-sm text-slate-600 mt-2 max-w-xs">{description}</p>
    )}
    {action && <div className="mt-6">{action}</div>}
  </div>
);
