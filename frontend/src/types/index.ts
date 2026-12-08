export type UserRole = 'student' | 'job_seeker';

export interface Profile {
  id: string;
  full_name?: string;
  role: UserRole;
  institution?: string;
  education_level?: string;
  graduation_year?: number;
  bio?: string;
  location?: string;
  created_at: string;
  updated_at: string;
}

export interface Skill {
  id: string;
  name: string;
  category?: string;
}

export interface UserSkill {
  id: string;
  user_id: string;
  skill_id: string;
  skill_name: string;
  category?: string;
  evidence_type: 'repository_detected' | 'assessment_verified';
  source?: string;
  confidence?: number;
  created_at: string;
}

export interface GitHubConnection {
  id: string;
  user_id: string;
  github_username: string;
  connected_at: string;
}

export interface Repository {
  id: string;
  github_connection_id: string;
  github_repo_id: number;
  full_name: string;
  description?: string;
  language?: string;
  stargazers_count: number;
  forks_count: number;
  updated_at_github: string;
  is_selected: boolean;
  created_at: string;
}

export interface Assessment {
  id: string;
  title: string;
  description?: string;
  type: 'mcq' | 'coding';
  skill_id: string;
  skill_name?: string;
  passing_score: number;
  is_active: boolean;
}

export interface AssessmentAttempt {
  id: string;
  user_id: string;
  assessment_id: string;
  score: number;
  max_score: number;
  passed: boolean;
  completed_at: string;
}

export interface JobDescription {
  id: string;
  user_id: string;
  title?: string;
  company?: string;
  raw_text: string;
  extracted_skills?: string[];
  created_at: string;
}

export interface GapAnalysisResult {
  skill: string;
  classification: 'matched' | 'partially_demonstrated' | 'missing' | 'unassessed';
  evidence_type: 'repository_detected' | 'assessment_verified' | null;
  explanation: string;
}

export interface GapAnalysis {
  id: string;
  user_id: string;
  job_description_id: string;
  results: GapAnalysisResult[];
  created_at: string;
}

export interface RoadmapItem {
  id: string;
  roadmap_id: string;
  milestone: string;
  title: string;
  description?: string;
  type: 'exercise' | 'project';
  order_index: number;
  is_completed: boolean;
  completed_at?: string;
}

export interface Roadmap {
  id: string;
  user_id: string;
  gap_analysis_id?: string;
  title: string;
  description?: string;
  created_at: string;
}

export interface Opportunity {
  id: string;
  title: string;
  company: string;
  description?: string;
  skills_required: string[];
  location?: string;
  application_url?: string;
  is_active: boolean;
  created_at: string;
}
