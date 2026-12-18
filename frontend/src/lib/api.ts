import { axios } from './apiClient';

// Resume Analysis API functions

export interface ResumeAnalysisCreateInput {
  resume_id: string;
  job_description_id?: string;
  title?: string;
}

export interface ResumeAnalysisResponse {
  id: string;
  user_id: string;
  resume_id: string;
  job_description_id: string | null;
  title: string;
  compatibility_score: number | null;
  score_breakdown: Record<string, unknown> | null;
  skill_matches: {
    matched: string[];
    partial: string[];
    missing: string[];
  };
  keyword_analysis: {
    found: string[];
    missing: string[];
    coverage_percentage: number;
  };
  resume_strengths: string[];
  improvement_recommendations: Array<{
    category: string;
    priority: string;
    title: string;
    description: string;
    action: string;
  }>;
  analysis_metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ResumeAnalysisListItem {
  id: string;
  title: string;
  compatibility_score: number | null;
  created_at: string;
}

export interface ResumeAnalysisListResponse {
  data: ResumeAnalysisListItem[];
  meta?: {
    total: number;
    page: number;
    pages: number;
  };
}

/** Create a new resume analysis */
export async function createResumeAnalysis(
  input: ResumeAnalysisCreateInput,
  onSuccess?: (data: ResumeAnalysisResponse) => void,
  onError?: (error: string) => void
) {
  try {
    const response = await axios.post<ResumeAnalysisResponse>(
      '/api/v1/resume-analyses',
      {
        resume_id: input.resume_id,
        job_description_id: input.job_description_id,
        title: input.title,
      }
    );
    onSuccess?.(response.data);
    return response.data;
  } catch (err: any) {
    const message =
      err.response?.data?.message || err.message || 'Failed to create analysis';
    onError?.(message);
    throw err;
  }
}

/** List all resume analyses for the current user */
export async function listResumeAnalyses(
  onSuccess?: (data: ResumeAnalysisListResponse) => void,
  onError?: (error: string) => void
) {
  try {
    const response = await axios.get<ResumeAnalysisListResponse>('/api/v1/resume-analyses');
    onSuccess?.(response.data);
    return response.data;
  } catch (err: any) {
    const message =
      err.response?.data?.message || err.message || 'Failed to list analyses';
    onError?.(message);
    throw err;
  }
}

/** Retrieve a specific resume analysis */
export async function getResumeAnalysis(
  analysisId: string,
  onSuccess?: (data: ResumeAnalysisResponse) => void,
  onError?: (error: string) => void
) {
  try {
    const response = await axios.get<ResumeAnalysisResponse>(
      `/api/v1/resume-analyses/${analysisId}`
    );
    onSuccess?.(response.data);
    return response.data;
  } catch (err: any) {
    const message =
      err.response?.data?.message || err.message || 'Failed to retrieve analysis';
    onError?.(message);
    throw err;
  }
}

/** Delete a resume analysis */
export async function deleteResumeAnalysis(
  analysisId: string,
  onSuccess?: () => void,
  onError?: (error: string) => void
) {
  try {
    const response = await axios.delete<void>(`/api/v1/resume-analyses/${analysisId}`);
    onSuccess?.();
    return;
  } catch (err: any) {
    const message =
      err.response?.data?.message || err.message || 'Failed to delete analysis';
    onError?.(message);
    throw err;
  }
}
"