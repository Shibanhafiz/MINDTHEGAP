export type RequirementType = 'required' | 'preferred';
export type GapStatus = 'matched' | 'partial' | 'missing';

export interface EvidenceItem {
  kind: 'declared_skill' | 'assessment' | 'github_repository';
  label: string;
  detail?: string | null;
}

export interface ExtractedSkillEvidence {
  skill_id: string;
  skill_name: string;
  category_name?: string | null;
  requirement_type: RequirementType;
  matched_text: string;
  evidence_snippet?: string | null;
}

export interface GapSkillResult {
  skill_id: string;
  skill_name: string;
  category_name?: string | null;
  requirement_type: RequirementType;
  status: GapStatus;
  explanation: string;
  matched_text?: string | null;
  evidence: EvidenceItem[];
  recommended_action?: string | null;
}

export interface RecommendationItem {
  priority: number;
  skill_name: string;
  requirement_type: RequirementType;
  reason: string;
  action: string;
}

export interface GapAnalysisSummary {
  id: string;
  job_description_id: string;
  title?: string | null;
  company?: string | null;
  created_at: string;
  required_skill_count: number;
  preferred_skill_count: number;
  matched_skill_count: number;
  partial_skill_count: number;
  missing_skill_count: number;
}

export interface GapAnalysisDetail extends GapAnalysisSummary {
  raw_text: string;
  extracted_required_skills: ExtractedSkillEvidence[];
  extracted_preferred_skills: ExtractedSkillEvidence[];
  unmatched_terms: string[];
  skill_results: GapSkillResult[];
  recommendations: RecommendationItem[];
  limitations: string[];
}
