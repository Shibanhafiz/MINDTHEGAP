export type OpportunityType =
  | 'internship'
  | 'job'
  | 'entry_level'
  | 'student_program'
  | 'hackathon'
  | 'competition'
  | 'training';

export type ExperienceLevel = 'entry' | 'junior' | 'mid' | 'senior' | 'any';

export type WorkMode = 'remote' | 'hybrid' | 'onsite';

export type EvidenceKind = 'assessment_verified' | 'declared' | 'github_detected';

export type RelevanceLevel = 'strong' | 'moderate' | 'limited' | 'unscored';

export interface MatchedSkill {
  skill_name: string;
  evidence: EvidenceKind[];
}

export interface OpportunityRelevance {
  level: RelevanceLevel;
  match_score: number | null;
  matched_required: MatchedSkill[];
  missing_required: string[];
  matched_preferred: MatchedSkill[];
  missing_preferred: string[];
  summary: string;
}

export interface Opportunity {
  id: string;
  title: string;
  company: string;
  description: string | null;
  opportunity_type: OpportunityType;
  experience_level: ExperienceLevel | null;
  work_mode?: WorkMode | null;
  eligibility?: string | null;
  location: string | null;
  skills_required: string[] | null;
  preferred_skills: string[] | null;
  application_url: string | null;
  application_deadline: string | null;
  is_published: boolean;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  relevance?: OpportunityRelevance | null;
}

export interface OpportunityList {
  items: Opportunity[];
  total: number;
  limit: number;
  offset: number;
}

export const OPPORTUNITY_TYPE_OPTIONS: { value: OpportunityType; label: string }[] = [
  { value: 'internship', label: 'Internship' },
  { value: 'job', label: 'Job' },
  { value: 'entry_level', label: 'Entry level' },
  { value: 'student_program', label: 'Student program' },
  { value: 'hackathon', label: 'Hackathon' },
  { value: 'competition', label: 'Competition' },
  { value: 'training', label: 'Training' },
];

export const EXPERIENCE_LEVEL_OPTIONS: { value: ExperienceLevel; label: string }[] = [
  { value: 'entry', label: 'Entry' },
  { value: 'junior', label: 'Junior' },
  { value: 'mid', label: 'Mid' },
  { value: 'senior', label: 'Senior' },
  { value: 'any', label: 'Any' },
];

export const WORK_MODE_OPTIONS: { value: WorkMode; label: string }[] = [
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'On-site' },
];

export const opportunityTypeLabel = (value: string): string =>
  OPPORTUNITY_TYPE_OPTIONS.find((option) => option.value === value)?.label ?? value;

export const experienceLevelLabel = (value: string): string =>
  EXPERIENCE_LEVEL_OPTIONS.find((option) => option.value === value)?.label ?? value;

export const workModeLabel = (value: string): string =>
  WORK_MODE_OPTIONS.find((option) => option.value === value)?.label ?? value;

export const evidenceKindLabel: Record<EvidenceKind, string> = {
  assessment_verified: 'Assessment-verified',
  declared: 'Self-declared',
  github_detected: 'GitHub-detected',
};

export const relevanceLevelLabel: Record<RelevanceLevel, string> = {
  strong: 'Strong match',
  moderate: 'Moderate match',
  limited: 'Limited match',
  unscored: 'No required skills listed',
};
