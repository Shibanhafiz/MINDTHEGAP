import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Loading } from '../components/ui/Loading';
import { Toggle } from '../components/ui/Toggle';
import { apiErrorMessage } from '../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../components/ui/useToast';
import { Sidebar } from '../components/layout/Sidebar';
import { useDisclosure } from '../components/ui/Dialog';
import { useIntersectionObserver } from '../hooks/useIntersectionObserver';

interface ResumeItem {
  id: string;
  display_name: string;
  file_type: string;
  file_size: number;
  processing_status: string;
}

interface JobDescriptionItem {
  id: string;
  title: string;
  company: string | null;
  extracted_skills: string | null;
}

interface SkillMatch {
  matched: string[];
  partial: string[];
  missing: string[];
}

interface KeywordAnalysis {
  found: string[];
  missing: string[];
  coverage_percentage: number;
}

interface Recommendation {
  category: string;
  priority: string;
  title: string;
  description: string;
  action: string;
}

interface AnalysisMetadata {
  resume_id: string;
  job_description_id: string | null;
  resume_file_type: string;
  analysis_timestamp: string;
}

interface AnalysisSetupFormValues {
  resume_id: string;
  job_description_id?: string;
  title: string;
}

const uploadSchema = yup.object({
  resume: yup.mixed()
    .test('file-type', 'Unsupported file type', (value: any) => {
      if (!value) return true;
      return true; // Resume is selected from existing, not uploaded
    }),
});

export const ResumeAnalysis = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  // State for analysis setup
  const [showSetup, setShowSetup] = useState(true);
  const [showReport, setShowReport] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showRewrite, setShowRewrite] = useState(false);

  // Form state
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<AnalysisSetupFormValues>({
    resolver: yupResolver(uploadSchema),
  });

  // Resume state
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [selectedResume, setSelectedResume] = useState<ResumeItem | null>(null);

  // Job description state
  const [jobDescriptions, setJobDescriptions] = useState<JobDescriptionItem[]>([]);
  const [selectedJobDescription, setSelectedJobDescription] = useState<
    | { id: string; title: string; company: string | null }
    | null
  >(null);

  // Analysis state
  const [analysis, setAnalysis] = useState<
    | {
        id: string;
        title: string;
        compatibility_score: number | null;
        score_breakdown: Record<string, unknown> | null;
        skill_matches: SkillMatch;
        keyword_analysis: KeywordAnalysis;
        resume_strengths: string[];
        improvement_recommendations: Recommendation[];
        analysis_metadata: AnalysisMetadata;
        created_at: string;
      }
    | null
  >(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Rewrite state
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [rewriteResult, setRewriteResult] = useState<
    | {
      section: string;
      original_content: string;
      rewritten_content: string;
      explanations: Array<{ category: string; title: string; description: string }>;
      job_title: string | null;
      compatibility_score: number | null;
    }
    | null
  >(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [rewriteError, setRewriteError] = useState<string | null>(null);

  // History state
  const [analyses, setAnalyses] = useState<ResumeAnalysisListItem[]>([]);
  const [currentAnalysisId, setCurrentAnalysisId] = useState<string | null>(null);

  // Load resumes
  useEffect(() => {
    if (!user) return;
    async function fetchResumes() {
      try {
        const response = await api.get<ResumeItem[]>('/api/v1/resumes');
        setResumes(response.data);
      } catch (err) {
        console.error('Failed to fetch resumes:', err);
      }
    }
    fetchResumes();
  }, [user]);

  // Load job descriptions (we'll use a simple input for new ones, but also fetch existing)
  useEffect(() => {
    if (!user) return;
    // For now, we'll allow pasting a job description ID or title
    // In a full implementation, there would be a JobDescription API
    async function fetchJobDescriptions() {
      try {
        const response = await api.get<JobDescriptionItem[]>('/api/v1/job-descriptions');
        setJobDescriptions(response.data);
      } catch (err) {
        console.error('Failed to fetch job descriptions:', err);
      }
    }
    fetchJobDescriptions();
  }, [user]);

  // Load analysis history
  useEffect(() => {
    if (!user) return;
    async function fetchAnalyses() {
      try {
        const response = await api.get<ResumeAnalysisListItem[]>('/api/v1/resume-analyses');
        setAnalyses(response.data);
      } catch (err) {
        console.error('Failed to fetch analyses:', err);
      }
    }
    fetchAnalyses();
  }, [user]);

  // Load analysis when resume or job changes
  useEffect(() => {
    if (!selectedResume || !selectedJobDescription) return;
    const resumeId = selectedResume.id;
    const jobDescriptionId = selectedJobDescription.id;

    async function loadAnalysis() {
      setIsAnalyzing(true);
      setAnalysisError(null);
      try {
        const response = await api.get<ResumeAnalysisResponse>(
          `/api/v1/resume-analyses?resume_id=${resumeId}&job_description_id=${jobDescriptionId}`
        );
        setAnalysis(response.data);
        setCurrentAnalysisId(response.data?.id || null);
        setIsAnalyzing(false);
      } catch (err: any) {
        // If no analysis exists, that's OK - we'll create one
        if (err.response?.status === 404) {
          setAnalysis(null);
          setCurrentAnalysisId(null);
        } else {
          setAnalysisError(err.message || 'Failed to load analysis');
        }
        setIsAnalyzing(false);
      }
    }

    loadAnalysis();
  }, [selectedResume, selectedJobDescription]);

  // Handle analysis creation/submission
  const onSubmit = async (values: AnalysisSetupFormValues) => {
    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      await api.createResumeAnalysis({
        resume_id: values.resume_id,
        job_description_id: values.job_description_id,
        title: values.title || `${selectedResume?.display_name} Analysis`,
      });
      setIsAnalyzing(false);
      // Refresh analysis history
      await api.listResumeAnalyses();
      setShowSetup(false);
      setShowHistory(true);
      useToast({
        title: 'Analysis created',
        description: 'Your resume analysis is being processed.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: any) {
      setAnalysisError(err.message || 'Failed to create analysis');
      useToast({
        title: 'Analysis failed',
        description: err.message || 'Please try again.',
        status: 'error',
        duration: 5000,
      });
      setIsAnalyzing(false);
    }
  };

  // Handle analyzing existing or opening a specific analysis
  const analysisIdFromUrl = searchParams.get('analysisId');
  useEffect(() => {
    if (analysisIdFromUrl) {
      api.getResumeAnalysis(analysisIdFromUrl).then(
        (data) => {
          setAnalysis(data);
          setCurrentAnalysisId(data.id);
          setShowSetup(false);
          setShowReport(true);
        },
        (err) => {
          useToast({
            title: 'Analysis not found',
            description: err.message || 'The analysis could not be found.',
            status: 'error',
            duration: 5000,
          });
        }
      );
    }
  }, [analysisIdFromUrl]);

  // Toast helpers
  const showToast = (opts: { title: string; description: string; status: string; duration?: number }) => {
    useToast({
      title: opts.title,
      description: opts.description,
      status: opts.status,
      duration: opts.duration ?? 3000,
    });
  };

  // Compute display strings
  const resumeDisplay = selectedResume
    ? `${selectedResume.display_name} (${selectedResume.file_type.toUpperCase()})`
    : 'No resume selected';

  const jobDisplay = selectedJobDescription
    ? selectedJobDescription.title
      ? `${selectedJobDescription.title} at ${selectedJobDescription.company || ''}`
      : 'New job description'
    : 'No job description selected';

  // Reduced-motion preference check
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />

      <main className="pt-4 lg:pt-6">
        <nav className="border-b border-border/50 mb-4">
          <div className="max-w-7xl mx-auto px-4">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-semibold text-ink">
                {showSetup ? 'Resume Analysis' : showReport ? 'Analysis Report' : 'Analysis History'}
              </h1>
              {showReport && (
                <button
                  onClick={() => setShowReport(false)}
                  className="text-sm text-accent-hover hover:underline"
                >
                  Back to setup
                </button>
              )}
            </div>
          </div>
        </nav>

        {/* ============= A. ANALYSIS SETUP ============= */}
        {showSetup && (
          <Card className="glass-card mb-6">
            <h2 className="text-xl font-semibold text-ink mb-3">Analyze Resume</h2>

            <p className="text-sm text-muted mb-4">
              Select an uploaded resume and a job description to analyze how well your resume matches the role.
            </p>

            {/* Resume Selection */}
            <div className="glass-card mb-4">
              <h3 className="text-sm font-medium text-ink-muted mb-2">Select Resume</h3>
              <p className="text-xs text-muted">{resumeDisplay}</p>

              {resumes.length === 0 ? (
                <EmptyState
                  title="No resumes uploaded"
                  description="Upload a resume first via the Resume page."
                >
                </EmptyState>
              ) : (
                <div className="space-y-2">
                  {resumes.map((resume) => (
                    <label key={resume.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="resume"
                        value={resume.id}
                        checked={selectedResume?.id === resume.id}
                        onChange={() => setSelectedResume(resume)}
                        className="hidden"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-ink truncate">{resume.display_name}</p>
                        <p className="text-xs text-muted">{resume.file_type.toUpperCase()} · {resume.file_size} KB</p>
                      </div>
                      <IconCheck
                        className={selectedResume?.id === resume.id ? 'text-accent' : 'text-muted'}
                        />
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Job Description Selection */}
            <div className="glass-card mb-4">
              <h3 className="text-sm font-medium text-ink-muted mb-2">Job Description</h3>

              <div className="space-y-3">
                {/* Paste new job description */}
                <div>
                  <label className="block text-sm font-medium text-ink mb-1">
                    Paste job description text or URL
                  </label>
                  <textarea
                    rows={3}
                    className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                    placeholder="Paste the job description text here..."
                    disabled={isAnalyzing}
                  ></textarea>
                </div>

                {/* Or select from existing */}
                {jobDescriptions.length > 0 ? (
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">
                      Or select an existing job description
                    </label>
                    <select
                      onChange={(e) => setSelectedJobDescription({
                        id: e.target.value,
                        title: e.target.options[e.target.selectedIndex].text,
                        company: null,
                      })}
                      className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                      disabled={isAnalyzing}
                    >
                      <option value="">-- Select a job description --</option>
                      {jobDescriptions.map((jd) => (
                        <option key={jd.id} value={jd.id}>
                          {jd.title}{jd.company && ` at ${jd.company}`}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <p className="text-xs text-muted mt-2">No job descriptions found</p>
                )}
              </div>
            </div>

            {/* Analysis Title */}
            {showSetup && (
              <div className="glass-card mb-4">
                <h3 className="text-sm font-medium text-ink-muted mb-2">Analysis Title</h3>
                <p className="text-xs text-muted">Optional: give your analysis a descriptive title</p>
                <input
                  type="text"
                  placeholder="e.g. Software Engineer Application"
                  {...register('title', { valueInfoToOptions: true })}
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm mt-1 focus:ring-2 focus:ring-accent focus:border-accent"
                  disabled={isAnalyzing}
                />
              </div>
            )}

            {/* Submit Button */}
            <div className="flex gap-3 pt-4">
              <Button
                disabled={isAnalyzing || !selectedResume || !selectedJobDescription}
                variant="primary"
                size="lg"
                className="w-full"
              >
                {isAnalyzing ? 'Analyzing…' : 'Analyze Resume'}
              </Button>
            </div>

            {/* Error State */}
            {analysisError && (
              <p role="alert" className="mt-3 text-sm text-error">{analysisError}</p>
            )}
          </Card>
        )}

        {/* ============= B. ANALYSIS REPORT ============= */}
        {showReport && analysis && (
          <Card className="glass-card">
            <h2 className="text-xl font-semibold text-ink mb-3">
              Analysis Report
            </h2>

            {/* Compatibility Score */}
            {analysis.compatibility_score !== null && (
              <div className="mb-6">
                <p className="text-base font-medium text-ink">
                  Job Compatibility Score: <strong>{analysis.compatibility_score}</strong>/100
                </p>
                <p className="text-sm text-muted mt-1">
                  {"This is an internal estimate based on available resume and profile evidence. It is not an actual ATS score or a guarantee of selection."}
                </p>
              </div>
            )}

            {/* Score Breakdown */}
            {analysis.score_breakdown && (
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <p className="text-xs text-muted mb-1">Required Skills</p>
                  <p className="font-medium text-ink">{(
                    (analysis.score_breakdown?.required_coverage ?? 0) * 100
                  ).toFixed(1)}%</p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Preferred Skills</p>
                  <p className="font-medium text-ink">{(
                    (analysis.score_breakdown?.preferred_coverage ?? 0) * 100
                  ).toFixed(1)}%</p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Projects & Experience</p>
                  <p className="font-medium text-ink">{(
                    (analysis.score_breakdown?.projects_experience_pct ?? 0) * 100
                  ).toFixed(1)}%</p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Keyword Coverage</p>
                  <p className="font-medium text-ink">{(
                    (analysis.score_breakdown?.keyword_coverage_pct ?? 0) * 100
                  ).toFixed(1)}%</p>
                </div>
              </div>
            )}

            {/* Skill Matches */}
            <div className="mb-6">
              <p className="text-sm font-medium text-ink mb-2">Skill Analysis</p>

              <div className="grid grid-cols-3 gap-3">
                {/* Matched */}
                <div>
                  <p className="text-xs text-muted mb-2">Matched <span>{analysis.skill_matches.matched.length}</span></p>
                  <div className="space-y-1">
                    {analysis.skill_matches.matched.map((skill) => (
                      <span
                        key={skill}
                        className="inline-block px-2 py-1 text-xs text-accent-bg rounded"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Partial */}
                <div>
                  <p className="text-xs text-muted mb-2">Partial <span>{analysis.skill_matches.partial.length}</span></p>
                  <div className="space-y-1">
                    {analysis.skill_matches.partial.map((skill) => (
                      <span
                        key={skill}
                        className="inline-block px-2 py-1 text-xs text-warning rounded"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Missing */}
                <div>
                  <p className="text-xs text-muted mb-2">Missing <span>{analysis.skill_matches.missing.length}</span></p>
                  <div className="space-y-1">
                    {analysis.skill_matches.missing.map((skill) => (
                      <span
                        key={skill}
                        className="inline-block px-2 py-1 text-xs text-error rounded"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Keyword Analysis */}
            <div className="mb-6">
              <p className="text-sm font-medium text-ink mb-2">Keyword Coverage</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-muted mb-1">Found</p>
                  <p className="font-medium text-ink">{analysis.keyword_analysis.found.length}</p>
                  <div className="mt-1">
                    {analysis.keyword_analysis.found.slice(0, 5).map((kw) => (
                      <span key={kw} className="inline-block px-1 py-0.5 text-xs text-muted rounded">{kw}</span>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Missing</p>
                  <p className="font-medium text-error">{analysis.keyword_analysis.missing.length}</p>
                  <div className="mt-1">
                    {analysis.keyword_analysis.missing.slice(0, 5).map((kw) => (
                      <span key={kw} className="inline-block px-1 py-0.5 text-xs text-error rounded">{kw}</span>
                    ))}
                  </div>
                </div>
              </div>
              <p className="text-sm text-muted mt-2">
                Coverage: {analysis.keyword_analysis.coverage_percentage}%
              </p>
            </div>

            {/* Resume Strengths */}
            {analysis.resume_strengths.length > 0 && (
              <div className="mb-6">
                <p className="text-sm font-medium text-ink mb-2">Resume Strengths</p>
                <div className="grid grid-cols-2 gap-2">
                  {analysis.resume_strengths.map((strength) => (
                    <span
                      key={strength}
                      className="inline-block px-2 py-1 text-xs text-accent-bg rounded"
                    >
                      {strength}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Improvement Recommendations */}
            {analysis.improvement_recommendations.length > 0 && (
              <div>
                <p className="text-sm font-medium text-ink mb-2">Improvement Recommendations</p>
                <div className="grid grid-cols-2 gap-3">
                  {analysis.improvement_recommendations.map((rec) => (
                    <div
                      key={rec.title}
                      className="p-3 rounded-lg border-l-4"
                      style={{
                        borderColor:
                          rec.priority === 'high'
                            ? 'text-error'
                            : rec.priority === 'medium'
                            ? 'text-warning'
                            : 'text-accent',
                      }}
                    >
                      <p className="font-medium text-ink truncated-line">{rec.title}</p>
                      <p className="text-xs text-muted">{rec.description}</p>
                      {rec.action && (
                        <a
                          href="#"
                          className="text-sm text-accent underline"
                        >
                          {rec.action}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Navigate back or view history */}
            <div className="mt-6 flex gap-2">
              <Button
                variant="secondary"
                onClick={() => setShowReport(false)}
              >
                Back to Analysis
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowHistory(true)}
              >
                View History
              </Button>
            </div>
          </Card>
        )}

        {/* ============= D. REWRITE RESULTS ============= */}
        {showRewrite && rewriteResult && (
          <Card className="glass-card mt-6">
            <h2 className="text-xl font-semibold text-ink mb-3">
              Rewrite Results
            </h2>

            <div className="mb-6">
              <p className="text-sm text-muted mb-2">Section: {rewriteResult.section}</p>
              <p className="text-sm text-muted mb-2">Job Title: {rewriteResult.job_title || 'N/A'}</p>
              <p className="text-sm text-muted mb-2">Compatibility Score: {rewriteResult.compatibility_score !== null ? rewriteResult.compatibility_score : 'N/A'} / 100</p>
            </div>

            <Card className="glass-card mb-4">
              <h3 className="text-sm font-medium text-ink mb-2">Original Content</h3>
              <p className="text-sm text-muted">{rewriteResult.original_content}</p>
            </Card>

            <Card className="glass-card mb-4">
              <h3 className="text-sm font-medium text-ink mb-2">AI-Rewritten Content</h3>
              <p className="text-sm text-muted">{rewriteResult.rewritten_content}</p>
            </Card>

            <div className="mb-6">
              <p className="text-sm font-medium text-ink mb-2">Improvement Explanations</p>
              <div className="space-y-2">
                {rewriteResult.explanations.map((exp, idx) => (
                  <div key={idx} className="p-3 rounded-lg border border-border">
                    <p className="font-medium text-ink">{exp.title}</p>
                    <p className="text-xs text-muted">{exp.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 flex gap-2">
              <Button variant="secondary" onClick={() => setShowRewrite(false)}>
                Back
              </Button>
            </div>
          </Card>
        )}

        {/* ============= C. ANALYSIS HISTORY ============= */}
        {showHistory && (
          <Card className="glass-card">
            <h2 className="text-xl font-semibold text-ink mb-3">Analysis History</h2>

            {analyses.length === 0 ? (
              <EmptyState
                title="No analyses yet"
                description="Create your first resume analysis above."
              >
              </EmptyState>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {analyses.map((analysis) => (
                  <div
                    key={analysis.id}
                    className="p-3 rounded-lg border-border hover:bg-surface-secondary transition-colors cursor-pointer"
                    onClick={() => {
                      setShowReport(true);
                      setCurrentAnalysisId(analysis.id);
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg border-border flex items-center justify-center">
                        <strong>
                          {analysis.compatibility_score !== null
                            ? Math.round(analysis.compatibility_score)
                            : '—'}
                        </strong>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-ink truncate line-clamp-1">
                          {analysis.title}
                        </p>
                        <p className="text-xs text-muted line-clamp-1">
                          {analysis.job_description_id
                            ? 'Job Description'
                            : 'Resume Analysis'}
                        </p>
                      </div>
                      <p className="text-xs text-muted">
                        {new Date(analysis.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {showHistory && (
              <div className="mt-4 flex gap-2">
                <Button variant="secondary" onClick={() => setShowHistory(false)}>
                  Close
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* ============= Analysis Setup Form ============= */}
        {showSetup && (
          <Card className="glass-card mt-6">
            <h2 className="text-xl font-semibold text-ink mb-3">
              Resume Analysis Setup
            </h2>
            <p className="text-sm text-muted mb-4">
              Select an uploaded resume and a job description to analyze how well your resume matches the role.
            </p>

            {/* Resume Selection */}
            <div className="glass-card mb-4">
              <h3 className="text-sm font-medium text-ink-muted mb-2">Select Resume</h3>
              <p className="text-xs text-muted">{resumeDisplay}</p>

              {resumes.length === 0 ? (
                <EmptyState
                  title="No resumes uploaded"
                  description="Upload a resume first via the Resume page."
                >
                </EmptyState>
              ) : (
                <div className="space-y-2">
                  {resumes.map((resume) => (
                    <label key={resume.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="resume"
                        value={resume.id}
                        checked={selectedResume?.id === resume.id}
                        onChange={() => setSelectedResume(resume)}
                        className="hidden"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-ink truncate">{resume.display_name}</p>
                        <p className="text-xs text-muted">{resume.file_type.toUpperCase()} · {resume.file_size} KB</p>
                      </div>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                        className={selectedResume?.id === resume.id ? 'text-accent' : 'text-muted'}
                      >
                        <path d="M5 12l6 6l6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Job Description Selection */}
            <div className="glass-card mb-4">
              <h3 className="text-sm font-medium text-ink-muted mb-2">Job Description</h3>

              <div>
                <label className="block text-sm font-medium text-ink mb-1">
                  Paste job description text or select from existing
                </label>
                <select
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value) {
                      setSelectedJobDescription({
                        id: value,
                        title: e.target.options[e.target.selectedIndex].text,
                        company: null,
                      });
                    } else {
                      setSelectedJobDescription(null);
                    }
                  }}
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                  disabled={isAnalyzing}
                >
                  <option value="">-- Select a job description --</option>
                  {jobDescriptions.map((jd) => (
                    <option key={jd.id} value={jd.id}>
                      {jd.title}{jd.company && ` at ${jd.company}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Analysis Title */}
            <div className="glass-card mb-4">
              <h3 className="text-sm font-medium text-ink-muted mb-2">Analysis Title</h3>
              <p className="text-xs text-muted">Optional: give your analysis a descriptive title</p>
              <input
                {...register('title', { valueInfoToOptions: true })}
                placeholder="e.g. Software Engineer Application"
                className="w-full rounded-lg border border-border px-3 py-2 text-sm mt-1 focus:ring-2 focus:ring-accent focus:border-accent"
                disabled={isAnalyzing}
              />
            </div>

            {/* Submit Button */}
            <div className="flex gap-3 pt-4">
              <Button
                disabled={isAnalyzing || !selectedResume || !selectedJobDescription}
                variant="primary"
                size="lg"
                className="w-full"
              >
                {isAnalyzing ? 'Analyzing…' : 'Analyze Resume'}
              </Button>
            </div>

            {/* Error State */}
            {analysisError && (
              <p role="alert" className="mt-3 text-sm text-error">{analysisError}</p>
            )}
          </Card>
        )}

        {/* Reduced motion notice */}
        {prefersReducedMotion && (
          <p className="mt-4 text-sm text-muted">
            Reduced motion mode is active. Animations have been minimized.
          </p>
        )}
      </main>
    </div>
  );
};

/** Check icon component for the resume list */
const IconCheck = ({
  children,
  className,
  ...props
}: React.SVGProps) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    <path d="M5 12hM12 12l7 7l-7 7" />
  </svg>
);