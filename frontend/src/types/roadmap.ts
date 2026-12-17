export type RoadmapItemType =
  | 'learning'
  | 'practice'
  | 'project'
  | 'verification'
  | 'exercise';

export type RoadmapPriority = 'high' | 'medium' | 'low';
export type RoadmapRequirementType = 'required' | 'preferred';

export interface RoadmapItem {
  id: string;
  roadmap_id: string;
  milestone: string;
  title: string;
  description: string | null;
  type: RoadmapItemType;
  order_index: number;
  is_completed: boolean;
  completed_at: string | null;
  skill_id: string | null;
  skill_name: string | null;
  requirement_type: RoadmapRequirementType | null;
  priority: RoadmapPriority;
  why_it_matters: string | null;
  recommended_action: string | null;
}

export interface RoadmapSummary {
  id: string;
  gap_analysis_id: string | null;
  title: string;
  description: string | null;
  job_title: string | null;
  company: string | null;
  created_at: string;
  updated_at: string;
  total_items: number;
  completed_items: number;
  progress_percentage: number;
}

export interface RoadmapDetail extends RoadmapSummary {
  items: RoadmapItem[];
}

export interface RoadmapList {
  items: RoadmapSummary[];
  total: number;
}

export const roadmapItemTypeLabel: Record<RoadmapItemType, string> = {
  learning: 'Learn',
  practice: 'Practice',
  project: 'Project',
  verification: 'Verify',
  exercise: 'Exercise',
};

export const roadmapPriorityLabel: Record<RoadmapPriority, string> = {
  high: 'High priority',
  medium: 'Medium priority',
  low: 'Low priority',
};
