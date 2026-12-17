export type ProficiencyLevel = 'beginner' | 'intermediate' | 'advanced';

export type AcquisitionSource =
  | 'academic'
  | 'self_learning'
  | 'project'
  | 'internship'
  | 'certification'
  | 'other';

export interface SkillCategory {
  id: string;
  name: string;
  description?: string | null;
}

export interface CatalogueSkill {
  id: string;
  name: string;
  normalized_name: string;
  category_id?: string | null;
  category_name?: string | null;
  description?: string | null;
}

export interface CatalogueResponse {
  categories: SkillCategory[];
  skills: CatalogueSkill[];
}

export interface UserSkill {
  id: string;
  skill_id: string;
  skill_name: string;
  category_name?: string | null;
  proficiency_level: ProficiencyLevel;
  acquisition_source: AcquisitionSource;
  years_of_experience?: number | null;
  evidence_url?: string | null;
  notes?: string | null;
  evidence_type?: string | null;
  source?: string | null;
  confidence?: number | null;
  verified?: boolean;
  created_at: string;
  updated_at: string;
}

export interface SkillSummary {
  total: number;
  beginner: number;
  intermediate: number;
  advanced: number;
  by_category: Record<string, number>;
}

export interface SkillCreateInput {
  skill_id: string;
  proficiency_level: ProficiencyLevel;
  acquisition_source: AcquisitionSource;
  years_of_experience?: number | null;
  evidence_url?: string | null;
  notes?: string | null;
}

export type SkillUpdateInput = Partial<
  Omit<SkillCreateInput, 'skill_id'>
>;

export const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'beginner',
  'intermediate',
  'advanced',
];

export const ACQUISITION_SOURCES: { value: AcquisitionSource; label: string }[] = [
  { value: 'academic', label: 'Academic coursework' },
  { value: 'self_learning', label: 'Self learning' },
  { value: 'project', label: 'Personal project' },
  { value: 'internship', label: 'Internship' },
  { value: 'certification', label: 'Certification' },
  { value: 'other', label: 'Other' },
];
