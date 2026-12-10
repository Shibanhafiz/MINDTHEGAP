export interface Opportunity {
  id: string;
  title: string;
  company: string;
  description: string | null;
  opportunity_type: 'internship' | 'job' | 'entry_level';
  experience_level: 'entry' | 'junior' | 'mid' | 'senior' | 'any' | null;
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
}

export interface OpportunityList {
  items: Opportunity[];
  total: number;
  limit: number;
  offset: number;
}
