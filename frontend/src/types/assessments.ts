export type AssessmentDifficulty =
  | 'beginner'
  | 'intermediate'
  | 'advanced';

export const ASSESSMENT_DIFFICULTIES: AssessmentDifficulty[] = [
  'beginner',
  'intermediate',
  'advanced',
];

export interface DifficultyAvailability {
  difficulty: AssessmentDifficulty;
  question_count: number;
  available: boolean;
}

export interface AssessmentSkillSummary {
  skill_id: string;
  skill_name: string;
  category_name?: string | null;
  difficulties: DifficultyAvailability[];
}

export interface AssessmentCatalogue {
  questions_per_attempt: number;
  pass_threshold?: number;
  skills: AssessmentSkillSummary[];
}

export interface AssessmentDetail extends AssessmentSkillSummary {
  description?: string | null;
  questions_per_attempt: number;
  pass_threshold?: number;
}

export interface AttemptOption {
  id: string;
  option_text: string;
  display_order: number;
}

export interface AttemptQuestion {
  id: string;
  question_text: string;
  display_order: number;
  options: AttemptOption[];
  selected_option_id?: string | null;
}

export interface AssessmentAttempt {
  id: string;
  skill_id: string;
  skill_name: string;
  category_name?: string | null;
  difficulty: AssessmentDifficulty;
  status: 'in_progress' | 'submitted';
  total_questions: number;
  correct_answers: number;
  score_percentage?: number | null;
  started_at: string;
  submitted_at?: string | null;
  time_taken_seconds?: number | null;
  answered_count: number;
  questions: AttemptQuestion[];
}

export interface AnswerSaved {
  attempt_id: string;
  question_id: string;
  selected_option_id: string;
  answered_count: number;
  total_questions: number;
}

export interface AssessmentSubmitResult {
  id: string;
  status: 'submitted';
  total_questions: number;
  correct_answers: number;
  score_percentage: number;
  passed?: boolean;
  pass_threshold?: number;
  submitted_at: string;
  time_taken_seconds: number;
}

export interface AttemptHistoryItem {
  id: string;
  skill_id: string;
  skill_name: string;
  category_name?: string | null;
  difficulty: AssessmentDifficulty;
  status: 'in_progress' | 'submitted';
  total_questions: number;
  correct_answers: number;
  score_percentage?: number | null;
  passed?: boolean | null;
  started_at: string;
  submitted_at?: string | null;
  time_taken_seconds?: number | null;
}

export interface AttemptHistory {
  items: AttemptHistoryItem[];
  total: number;
  limit: number;
  offset: number;
  pass_threshold?: number;
}

export interface ResultOption {
  id: string;
  option_text: string;
  display_order: number;
  is_selected: boolean;
  is_correct: boolean;
}

export interface ResultQuestion {
  id: string;
  question_text: string;
  explanation: string;
  display_order: number;
  selected_option_id?: string | null;
  correct_option_id: string;
  is_correct: boolean;
  options: ResultOption[];
}

export interface AttemptResult {
  id: string;
  skill_id: string;
  skill_name: string;
  category_name?: string | null;
  difficulty: AssessmentDifficulty;
  status: 'submitted';
  total_questions: number;
  correct_answers: number;
  score_percentage: number;
  passed?: boolean;
  pass_threshold?: number;
  started_at: string;
  submitted_at: string;
  time_taken_seconds: number;
  questions: ResultQuestion[];
}
