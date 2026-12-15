import type { PropsWithChildren } from 'react';

interface LoadingProps extends PropsWithChildren {
  fullPage?: boolean;
}

export const Loading = ({ children, fullPage }: LoadingProps) => (
  <div
    role="status"
    aria-live="polite"
    className={`flex flex-col items-center justify-center gap-4 text-muted ${fullPage ? 'h-screen' : 'py-8'}`}
  >
    <div
      aria-hidden="true"
      className="w-8 h-8 border-4 border-border border-t-accent rounded-full animate-spin"
    />
    {children ? (
      <span className="text-sm">{children}</span>
    ) : (
      <span className="sr-only">Loading…</span>
    )}
  </div>
);

Loading.displayName = 'Loading';
