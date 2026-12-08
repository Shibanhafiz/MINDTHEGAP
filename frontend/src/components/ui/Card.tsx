import type { PropsWithChildren } from 'react';

interface CardProps extends PropsWithChildren {
  className?: string;
}

export const Card = ({ children, className }: CardProps) => (
  <div className={`bg-white border border-slate-200 rounded-md p-6 shadow-sm ${className}`}>
    {children}
  </div>
);
