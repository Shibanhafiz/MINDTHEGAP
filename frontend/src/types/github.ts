export interface LanguageStat {
  language_name: string;
  bytes_count: number;
  percentage: number;
}

export interface TechnologyEvidence {
  technology_name: string;
  skill_id?: string | null;
  skill_name?: string | null;
  detection_source: string;
  evidence_description?: string | null;
  confidence_level: 'strong' | 'moderate' | 'limited';
}

export interface RepositoryFileEvidence {
  file_path: string;
  file_type: string;
  evidence_category: string;
}

export interface RepositorySummary {
  id: string;
  github_owner: string;
  repository_name: string;
  repository_url: string;
  description?: string | null;
  primary_language?: string | null;
  stars_count?: number | null;
  forks_count?: number | null;
  open_issues_count?: number | null;
  repository_size?: number | null;
  default_branch: string;
  visibility: string;
  last_analyzed_at?: string | null;
  analysis_status?: string | null;
  detected_technologies_count: number;
  updated_at: string;
}

export interface AnalysisHistoryItem {
  id: string;
  status: string;
  analyzed_at: string;
  completed_at?: string | null;
  summary?: string | null;
}

export interface AnalysisDetail {
  id: string;
  repository: RepositorySummary;
  status: string;
  analyzed_at: string;
  completed_at?: string | null;
  summary?: string | null;
  readme_summary?: string | null;
  languages: LanguageStat[];
  technologies: TechnologyEvidence[];
  files: RepositoryFileEvidence[];
  warnings: string[];
}
