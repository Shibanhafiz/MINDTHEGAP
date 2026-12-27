import type { ReactNode, SVGProps } from 'react';

export type IconProps = SVGProps<SVGSVGElement> & { title?: string; size?: number | string };

const Icon = ({
  title,
  children,
  size,
  width,
  height,
  ...props
}: IconProps & { children: ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    width={size ?? width ?? 18}
    height={size ?? height ?? 18}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden={title ? undefined : true}
    role={title ? 'img' : 'presentation'}
    focusable="false"
    {...props}
  >
    {title ? <title>{title}</title> : null}
    {children}
  </svg>
);

/** Dashboard / overview. */
export const IconHome = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V21h14V9.5" />
  </Icon>
);

/** Profile / person. */
export const IconUser = (props: IconProps) => (
  <Icon {...props}>
    <path d="M20 21a8 8 0 0 0-16 0" />
    <circle cx="12" cy="7" r="4" />
  </Icon>
);

/** Skills / capability. */
export const IconSkill = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 2 3 7l9 5 9-5-9-5Z" />
    <path d="m3 17 9 5 9-5" />
    <path d="m3 12 9 5 9-5" />
  </Icon>
);

/** Assessments. */
export const IconAssessments = (props: IconProps) => (
  <Icon {...props}>
    <path d="M9 11l2 2 4-4" />
    <path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
    <path d="M14 3v5h5" />
  </Icon>
);

/** Career / goal. */
export const IconTarget = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
  </Icon>
);

/** Roadmap / path. */
export const IconRoadmap = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 5h6v6H4zM14 13h6v6h-6z" />
    <path d="M10 8h2a2 2 0 0 1 2 2v3" />
  </Icon>
);

/** GitHub (simple mark). */
export const IconGitHub = (props: IconProps) => (
  <Icon {...props}>
    <path d="M9 19c-4 1-4-2-6-2m12 4v-3.9a3.4 3.4 0 0 0-.9-2.6c3-.3 6.1-1.5 6.1-6.6a5.1 5.1 0 0 0-1.4-3.6 4.8 4.8 0 0 0-.1-3.5S17.7.4 15 2.2a12.8 12.8 0 0 0-6 0C6.3.4 5.3.8 5.3.8a4.8 4.8 0 0 0-.1 3.5A5.1 5.1 0 0 0 3.8 7.9c0 5.1 3.1 6.3 6.1 6.6a3.4 3.4 0 0 0-.9 2.6V21" />
  </Icon>
);

/** Opportunities / work. */
export const IconBriefcase = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
    <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M3 12h18" />
  </Icon>
);

/** Admin / shield. */
export const IconShield = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 3 20 6v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3Z" />
    <path d="m9 12 2 2 4-4" />
  </Icon>
);

/** Admin: users. */
export const IconUsers = (props: IconProps) => (
  <Icon {...props}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </Icon>
);

/** Log out. */
export const IconLogOut = (props: IconProps) => (
  <Icon {...props}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="M16 17l5-5-5-5" />
    <path d="M21 12h-9" />
  </Icon>
);

export const IconSearch = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Icon>
);

export const IconX = (props: IconProps) => (
  <Icon {...props}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Icon>
);

export const IconChevronDown = (props: IconProps) => (
  <Icon {...props}>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);

/** Resume / document. */
export const IconResume = (props: IconProps) => (
  <Icon {...props}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" />
    <path d="M16 13H8" />
    <path d="M16 17H8" />
    <path d="M10 9H8" />
  </Icon>
);

/** Admin: question bank. */
export const IconQuestions = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="10" />
    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
    <path d="M12 17h.01" />
  </Icon>
);

/** Admin: reports. */
export const IconReports = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3 3v16a2 2 0 0 0 2 2h16" />
    <path d="M18 17V9" />
    <path d="M13 17V5" />
    <path d="M8 17v-3" />
  </Icon>
);

/** Mobile "More" disclosure trigger. */
export const IconMore = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="5" r="1.5" />
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="12" cy="19" r="1.5" />
  </Icon>
);
