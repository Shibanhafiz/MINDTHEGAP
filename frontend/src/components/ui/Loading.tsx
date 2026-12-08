import type { PropsWithChildren } from 'react';

interface LoadingProps extends PropsWithChildren {
  fullPage?: boolean;
}

export const Loading = ({ children, fullPage }: LoadingProps) => (
  <div
    className={`flex flex-col items-center justify-center gap-4 text-slate-600 ${
      fullPage ? 'h-screen' : 'py-8'
    }`}
  >
    <div className="w-8 h-8 border-4 border-slate-200 border-t-indigo-600 rounded-full animate-spin" />
    {children && <span className="text-sm">{children}</span>}
  </div>
);
