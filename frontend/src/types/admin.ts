export interface AdminStats {
  total_users: number;
  active_users: number;
  disabled_users: number;
  total_skills: number;
  total_assessments_taken: number;
  total_gap_analyses: number;
  total_opportunities: number;
  published_opportunities: number;
  open_reports: number;
}

export interface AdminUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

export interface AdminUserList {
  items: AdminUser[];
  total: number;
  limit: number;
  offset: number;
}

export interface QuestionOption {
  id?: string;
  option_text: string;
  display_order: number;
  is_correct: boolean;
}

export interface AdminQuestion {
  id: string;
  skill_id: string;
  skill_name: string;
  question_text: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  explanation: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  options: QuestionOption[];
}

export interface AdminQuestionList {
  items: AdminQuestion[];
  total: number;
  limit: number;
  offset: number;
}
