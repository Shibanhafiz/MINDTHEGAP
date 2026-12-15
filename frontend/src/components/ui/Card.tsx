import type { PropsWithChildren } from 'react';

interface CardProps extends PropsWithChildren {
  className?: string;
  elevated?: boolean;
  material?: 'solid' | 'glass' | 'glassElevated';
}

export const Card = ({ children, className, elevated, material = 'solid' }: CardProps) => {
  let materialClass = '';
  if (material === 'glass') materialClass = 'glass-surface';
  if (material === 'glassElevated') materialClass = 'glass-elevated';
  const elevatedClass = elevated ? 'mtg-card-elevated' : '';

  return (
    <div className={`mtg-card ${materialClass} ${elevatedClass} ${className}`}>
      {children}
    </div>
  );
};

Card.displayName = 'Card';
