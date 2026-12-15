import type { PropsWithChildren } from 'react';

interface PageHeaderProps extends PropsWithChildren {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const PageHeader = ({ eyebrow, title, description, action }: PageHeaderProps) => (
  <div className="mtg-page-header">
    {eyebrow && <p className="mtg-eyebrow">{eyebrow}</p>}
    <div className="flex items-center justify-between mb-2">
      <h1 className="mtg-page-title">{title}</h1>
      {action && <div className="ml-auto">{action}</div>}
    </div>
    {description && <p className="mtg-page-description">{description}</p>}
  </div>
);

PageHeader.displayName = 'PageHeader';

interface SectionHeaderProps extends PropsWithChildren {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const SectionHeader = ({ title, description, action }: SectionHeaderProps) => (
  <div className="mtg-section-header">
    <div>
      <h2 className="mtg-section-title">{title}</h2>
      {description && <p className="mtg-section-description">{description}</p>}
    </div>
    {action && <div className="ml-auto">{action}</div>}
  </div>
);

SectionHeader.displayName = 'SectionHeader';
