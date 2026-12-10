export interface Report {
  id: string;
  reporter_user_id: string;
  target_type: 'opportunity' | 'user' | 'assessment_question' | 'platform';
  target_id: string | null;
  reason: string;
  description: string;
  status: 'open' | 'under_review' | 'resolved' | 'dismissed';
  resolution_note: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReportList {
  items: Report[];
  total: number;
  limit: number;
  offset: number;
}
