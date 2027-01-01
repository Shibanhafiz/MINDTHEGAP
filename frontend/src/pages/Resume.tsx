import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, API_BASE_URL } from '../lib/api';
import { errorMessage } from '../lib/format';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../hooks/useAuth';
import { toast } from '../components/ui/useToast';

interface ResumeStructuredData {
  full_name: string | null;
  email: string | null;
  phone: string | null;
  professional_summary: string | null;
  education: string[];
  skills: string[];
  projects: string[];
  work_experience: string[];
  certifications: string[];
  achievements: string[];
}

interface ResumeItem {
  id: string;
  user_id?: string;
  original_filename: string;
  display_name: string;
  file_type: string;
  file_size: number;
  processing_status: string;
  processing_error?: string | null;
  extracted_text?: string | null;
  structured_data?: Partial<ResumeStructuredData> | null;
  created_at: string;
  updated_at?: string;
}

interface ResumeAnalysisResult {
  id: string;
  user_id?: string;
  resume_id: string;
  job_description_id?: string | null;
  title?: string | null;
  compatibility_score?: number | null;
  score_breakdown?: Record<string, unknown> | null;
  skill_matches?: { matched?: string[]; partial?: string[]; missing?: string[] } | null;
  keyword_analysis?: { found?: string[]; missing?: string[]; coverage_percentage?: number } | null;
  resume_strengths?: string[] | null;
  improvement_recommendations?: Array<{
    category?: string;
    priority?: string;
    title?: string;
    description?: string;
    action?: string;
  }> | null;
  analysis_metadata?: Record<string, unknown> | null;
  created_at: string;
  updated_at?: string;
}

interface ResumeRewriteResult {
  id: string;
  user_id?: string;
  resume_id: string;
  job_description_id?: string | null;
  section: string;
  original_content: string;
  rewritten_content: string;
  job_title?: string | null;
  compatibility_score?: number | null;
  generation_metadata?: Record<string, unknown> | null;
  created_at: string;
  updated_at?: string;
}

const REWRITE_SECTIONS: Array<{ value: string; label: string }> = [
  { value: 'professional_summary', label: 'Professional summary' },
  { value: 'work_experience', label: 'Work experience' },
  { value: 'project_descriptions', label: 'Project descriptions' },
  { value: 'skills', label: 'Skills' },
  { value: 'achievements', label: 'Achievements' },
  { value: 'certifications_education', label: 'Certifications / education' },
];

const MAX_FILE_BYTES = 5 * 1024 * 1024;

function firstFile(value: unknown): File | null {
  if (typeof File !== 'undefined' && value instanceof File) return value;
  if (typeof FileList !== 'undefined' && value instanceof FileList) return value.item(0);
  if (Array.isArray(value)) {
    const found = value.find((item) => typeof File !== 'undefined' && item instanceof File);
    return (found as File | undefined) ?? null;
  }
  return null;
}

const uploadSchema = yup.object({
  resume: yup
    .mixed()
    .test('required', 'Choose a PDF or DOCX resume to upload.', (value) => firstFile(value) !== null)
    .test('file-type', 'Unsupported file type. Upload a PDF or DOCX file.', (value) => {
      const file = firstFile(value);
      if (!file) return true;
      const ext = file.name.split('.').pop()?.toLowerCase();
      return ext === 'pdf' || ext === 'docx';
    })
    .test('file-size', 'File is too large. Maximum size is 5 MB.', (value) => {
      const file = firstFile(value);
      return !file || file.size <= MAX_FILE_BYTES;
    }),
});

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

const emptyStructuredData: ResumeStructuredData = {
  full_name: null,
  email: null,
  phone: null,
  professional_summary: null,
  education: [],
  skills: [],
  projects: [],
  work_experience: [],
  certifications: [],
  achievements: [],
};

function normalizeStructuredData(
  data: Partial<ResumeStructuredData> | null | undefined,
): ResumeStructuredData {
  if (!data) return emptyStructuredData;
  return {
    full_name: data.full_name ?? null,
    email: data.email ?? null,
    phone: data.phone ?? null,
    professional_summary: data.professional_summary ?? null,
    education: data.education ?? [],
    skills: data.skills ?? [],
    projects: data.projects ?? [],
    work_experience: data.work_experience ?? [],
    certifications: data.certifications ?? [],
    achievements: data.achievements ?? [],
  };
}

export const Resume = () => {
  const { user } = useAuth();

  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [selectedResume, setSelectedResume] = useState<ResumeItem | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [structuredData, setStructuredData] = useState<ResumeStructuredData>(emptyStructuredData);
  const [showExtracted, setShowExtracted] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Analysis workspace
  const [analysisResumeId, setAnalysisResumeId] = useState('');
  const [analysisTitle, setAnalysisTitle] = useState('');
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<ResumeAnalysisResult | null>(null);
  const [analysisHistory, setAnalysisHistory] = useState<ResumeAnalysisResult[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Rewrite workspace (existing backend: deterministic rewrite suggestions)
  const [rewriteResumeId, setRewriteResumeId] = useState('');
  const [rewriteSection, setRewriteSection] = useState('professional_summary');
  const [rewriteAnalysisId, setRewriteAnalysisId] = useState('');
  const [rewriteLoading, setRewriteLoading] = useState(false);
  const [rewriteError, setRewriteError] = useState<string | null>(null);
  const [rewriteResult, setRewriteResult] = useState<ResumeRewriteResult | null>(null);
  const [rewriteDraft, setRewriteDraft] = useState('');
  const [rewriteAccepted, setRewriteAccepted] = useState(false);
  const [rewriteHistory, setRewriteHistory] = useState<ResumeRewriteResult[]>([]);
  const [rewriteHistoryLoading, setRewriteHistoryLoading] = useState(false);
  const [rewriteHistoryError, setRewriteHistoryError] = useState<string | null>(null);
  const [rewriteSavingVersion, setRewriteSavingVersion] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<{ resume: FileList | File | null }>({
    resolver: yupResolver(uploadSchema) as any,
  });

  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const fileInputRegistration = register('resume', {
    onChange: (event) => {
      const file = firstFile(event.target?.files);
      setSelectedFileName(file?.name ?? null);
    },
  });

  // Fetch resumes on mount
  useEffect(() => {
    if (!user) return;
    async function fetchResumes() {
      try {
        setLoadError(null);
        const response = await api.get<ResumeItem[]>('/api/v1/resumes/');
        setResumes(Array.isArray(response) ? response : []);
      } catch (err) {
        console.error('Failed to fetch resumes:', err);
        setLoadError(errorMessage(err, 'Failed to load resumes.'));
      }
    }
    fetchResumes();
  }, [user]);

  // Populate the structured details view from the selected resume record.
  useEffect(() => {
    if (!selectedResume) {
      setShowExtracted(false);
      setStructuredData(emptyStructuredData);
      return;
    }
    setStructuredData(normalizeStructuredData(selectedResume.structured_data));
    setShowExtracted(true);
  }, [selectedResume]);

  useEffect(() => {
    if (!user?.id) return;
    void loadAnalysisHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  async function loadAnalysisHistory() {
    try {
      setHistoryError(null);
      setHistoryLoading(true);
      const response = await api.get<ResumeAnalysisResult[]>('/api/v1/resume-analyses/');
      setAnalysisHistory(Array.isArray(response) ? response : []);
    } catch (err) {
      console.error('Failed to load resume analyses:', err);
      setHistoryError(errorMessage(err, 'Failed to load analysis history.'));
    } finally {
      setHistoryLoading(false);
    }
  }

  const onUploadSubmit = async (data: { resume: FileList | File | null }) => {
    if (!user) return;
    const file = firstFile(data.resume);
    if (!file) {
      setUploadError('Choose a PDF or DOCX resume to upload.');
      return;
    }
    setUploadProgress(0);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append('file', file, file.name);
      setUploadProgress(20);
      const response = await api.post<ResumeItem>('/api/v1/resumes/', formData, {
        onUploadProgress: (progress: { loaded?: number; total?: number }) => {
          const loaded = progress.loaded ?? 0;
          const total = progress.total ?? 0;
          if (total > 0) setUploadProgress(Math.min(95, Math.round((loaded / total) * 100)));
        },
      });
      setResumes((prev) => [response, ...prev.filter((r) => r.id !== response.id)]);
      setShowUpload(false);
      setUploadProgress(0);
      setSelectedFileName(null);
      reset();
      toast({
        title: 'Resume uploaded successfully',
        description: 'Your resume is being processed.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: unknown) {
      const message = errorMessage(err, 'Unknown error');
      setUploadError(message);
      setUploadProgress(0);
      toast({
        title: 'Upload failed',
        description: message,
        status: 'error',
        duration: 5000,
      });
    }
  };

  const askDeleteResume = (resume: ResumeItem) => {
    setSelectedResume(resume);
    setShowDeleteConfirm(true);
  };

  const confirmDeleteResume = async (resumeId: string) => {
    if (!resumeId) return;
    setDeleting(true);
    try {
      await api.delete(`/api/v1/resumes/${resumeId}`);
      setResumes((prev) => prev.filter((r) => r.id !== resumeId));
      if (selectedResume?.id === resumeId) setSelectedResume(null);
      setShowDeleteConfirm(false);
      setIsEditing(false);
      toast({
        title: 'Resume deleted',
        description: 'Your resume has been removed.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: unknown) {
      setShowDeleteConfirm(true);
      toast({
        title: 'Delete failed',
        description: errorMessage(err, 'Please try again.'),
        status: 'error',
        duration: 5000,
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleEditConfirm = async (resumeId: string) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      toast({
        title: 'Name required',
        description: 'Enter a display name for this resume.',
        status: 'error',
        duration: 3000,
      });
      return;
    }
    setSavingName(true);
    try {
      const response = await api.patch<ResumeItem>(`/api/v1/resumes/${resumeId}`, null, {
        params: { new_display_name: trimmed },
      });
      const updated =
        response && (response as ResumeItem).id
          ? { ...selectedResume, ...response, display_name: response.display_name ?? trimmed }
          : { ...(selectedResume as ResumeItem), display_name: trimmed };
      setResumes((prev) => prev.map((r) => (r.id === resumeId ? updated : r)));
      if (selectedResume?.id === resumeId) setSelectedResume(updated);
      setIsEditing(false);
      setEditName('');
      toast({
        title: 'Resume renamed',
        description: 'Your resume display name has been updated.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: unknown) {
      toast({
        title: 'Rename failed',
        description: errorMessage(err, 'Please try again.'),
        status: 'error',
        duration: 5000,
      });
    } finally {
      setSavingName(false);
    }
  };

  const handleRunAnalysis = async () => {
    if (!analysisResumeId) {
      setAnalysisError('Select a resume to analyze.');
      return;
    }
    setAnalysisError(null);
    setAnalysisLoading(true);
    try {
      const payload: { resume_id: string; title?: string } = { resume_id: analysisResumeId };
      const trimmedTitle = analysisTitle.trim();
      if (trimmedTitle) payload.title = trimmedTitle;
      const created = await api.post<ResumeAnalysisResult>('/api/v1/resume-analyses/', payload);
      setAnalysisResult(created);
      setAnalysisHistory((prev) => [created, ...prev.filter((a) => a.id !== created.id)]);
      toast({
        title: 'Analysis complete',
        description: 'Your resume analysis is ready.',
        status: 'success',
        duration: 3000,
      });
    } catch (err) {
      const message = errorMessage(err, 'Failed to analyze resume.');
      setAnalysisError(message);
      toast({
        title: 'Analysis failed',
        description: message,
        status: 'error',
        duration: 5000,
      });
    } finally {
      setAnalysisLoading(false);
    }
  };

  const handleOpenAnalysis = async (analysisId: string) => {
    setAnalysisError(null);
    try {
      const detail = await api.get<ResumeAnalysisResult>(`/api/v1/resume-analyses/${analysisId}`);
      setAnalysisResult(detail);
    } catch (err) {
      const message = errorMessage(err, 'Failed to load analysis.');
      setAnalysisError(message);
    }
  };

  async function loadRewriteHistory() {
    try {
      setRewriteHistoryError(null);
      setRewriteHistoryLoading(true);
      const response = await api.get<ResumeRewriteResult[]>('/api/v1/resume-rewrites/');
      setRewriteHistory(Array.isArray(response) ? response : []);
    } catch (err) {
      const message = errorMessage(err, 'Failed to load rewrite history.');
      setRewriteHistoryError(message);
    } finally {
      setRewriteHistoryLoading(false);
    }
  }

  useEffect(() => {
    if (!user) return;
    void loadRewriteHistory();
  }, [user]);

  useEffect(() => {
    if (!rewriteResumeId && resumes.length > 0) setRewriteResumeId(resumes[0].id);
  }, [resumes, rewriteResumeId]);

  const handleGenerateRewrite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewriteResumeId) {
      setRewriteError('Select a resume to rewrite.');
      return;
    }
    if (!rewriteSection) {
      setRewriteError('Select a section to rewrite.');
      return;
    }
    const selectedAnalysis = analysisHistory.find((a) => a.id === rewriteAnalysisId) || null;
    try {
      setRewriteLoading(true);
      setRewriteError(null);
      setRewriteAccepted(false);
      const payload: Record<string, unknown> = {
        resume_id: rewriteResumeId,
        section: rewriteSection,
      };
      if (selectedAnalysis?.job_description_id) payload.job_description_id = selectedAnalysis.job_description_id;
      if (rewriteAnalysisId) payload.analysis_id = rewriteAnalysisId;
      const created = await api.post<ResumeRewriteResult>('/api/v1/resume-rewrites/', payload);
      setRewriteResult(created);
      setRewriteDraft(created.rewritten_content || '');
      setRewriteHistory((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      toast({ title: 'Rewrite generated', description: 'Review the suggested rewrite before applying it.', status: 'success', duration: 3000 });
    } catch (err) {
      const message = errorMessage(err, 'Failed to generate rewrite.');
      setRewriteError(message);
      toast({ title: 'Rewrite failed', description: message, status: 'error', duration: 5000 });
    } finally {
      setRewriteLoading(false);
    }
  };

  const handleAcceptRewrite = () => {
    if (!rewriteResult) return;
    setRewriteAccepted(true);
    toast({ title: 'Rewrite accepted', description: 'You can edit the accepted text and save it as a new resume version.', status: 'success', duration: 3000 });
  };

  const handleRejectRewrite = () => {
    setRewriteAccepted(false);
    setRewriteDraft(rewriteResult?.rewritten_content || '');
    toast({ title: 'Rewrite rejected', description: 'Original content was kept. The suggestion was not applied.', status: 'info', duration: 2500 });
  };

  const handleSaveAcceptedRewriteAsVersion = async () => {
    if (!rewriteResult) return;
    if (!rewriteAccepted) {
      setRewriteError('Accept the rewrite before saving it as a new version.');
      return;
    }
    try {
      setRewriteSavingVersion(true);
      setRewriteError(null);
      // Base content: latest saved version for this resume (if any), else empty structure.
      let base: any = {
        personal_info: {},
        summary: '',
        experiences: [],
        educations: [],
        projects: [],
        skills: [],
      };
      let existingVersions: Array<{ id: string; content?: unknown; version_number?: number; template?: string | null }> = [];
      try {
        const versions = await api.get<Array<{ id: string; content?: unknown; version_number?: number; template?: string | null }>>(
          `/api/v1/resume-versions/?resume_id=${encodeURIComponent(rewriteResult.resume_id)}`
        );
        existingVersions = Array.isArray(versions) ? versions : [];
        const latest = existingVersions.length > 0 ? existingVersions[0] : null;
        if (latest?.content) {
          const parsed = typeof latest.content === 'string' ? JSON.parse(latest.content) : latest.content;
          if (parsed && typeof parsed === 'object') base = { ...base, ...(parsed as Record<string, unknown>) };
        }
      } catch (err) {
        const message = errorMessage(err, 'Failed to load existing resume versions.');
        setRewriteError(message);
        toast({ title: 'Load versions failed', description: message, status: 'error', duration: 5000 });
        return;
      }

      const next = { ...base };
      if (rewriteResult.section === 'professional_summary') {
        next.summary = rewriteDraft;
      } else {
        const map = (next.accepted_rewrites && typeof next.accepted_rewrites === 'object') ? { ...(next.accepted_rewrites as Record<string, unknown>) } : {};
        map[rewriteResult.section] = {
          rewritten_content: rewriteDraft,
          original_content: rewriteResult.original_content,
          accepted_at: new Date().toISOString(),
          job_title: rewriteResult.job_title ?? null,
          analysis_id: rewriteAnalysisId || null,
        };
        next.accepted_rewrites = map;
      }

      const versionNumber = Math.max(
        0,
        ...existingVersions.map((v) => Number(v.version_number) || 0)
      ) + 1;
      await api.post('/api/v1/resume-versions/', {
        resume_id: rewriteResult.resume_id,
        name: `Rewrite - ${REWRITE_SECTIONS.find(s => s.value === rewriteResult.section)?.label || rewriteResult.section} (${new Date().toLocaleDateString()})`,
        description: 'Created from accepted resume rewrite suggestion',
        content: JSON.stringify(next),
        template: 'professional',
        version_number: versionNumber,
        is_default: false,
      });
      toast({ title: 'Saved as new version', description: 'Accepted rewrite was saved as a new resume version. Original versions were not overwritten.', status: 'success', duration: 4000 });
    } catch (err) {
      const message = errorMessage(err, 'Failed to save accepted rewrite as a version.');
      setRewriteError(message);
      toast({ title: 'Save failed', description: message, status: 'error', duration: 5000 });
    } finally {
      setRewriteSavingVersion(false);
    }
  };

  const selectedAnalysisResume = resumes.find((r) => r.id === analysisResumeId) ?? null;
  const scoreLabel = analysisResult?.job_description_id ? 'Job compatibility score' : 'Resume quality score';

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 px-4 py-4 lg:px-6">
        <h1 className="text-2xl font-semibold text-ink">
          {user?.full_name ? `Resume · ${user.full_name}` : 'Resume'}
        </h1>
      </header>

      <div className="p-4 lg:p-6">
        {/* Upload section */}
        <Card className="mb-6 glass-card">
          <h2 className="text-xl font-semibold text-ink mb-3">Upload Resume</h2>
          <p className="text-sm text-muted mb-4">
            Accepted formats: PDF or DOCX. Maximum file size: 5 MB.
          </p>

          {/* Upload form */}
          {showUpload ? (
            <form onSubmit={handleSubmit(onUploadSubmit)} className="space-y-4" noValidate>
              <div>
                <div
                  className="rounded-lg border-2 border-border px-6 py-8 text-center transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent hover:bg-surface-secondary"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (event.dataTransfer?.files?.length) {
                      setValue('resume', event.dataTransfer.files, { shouldValidate: true });
                      const file = firstFile(event.dataTransfer.files);
                      setSelectedFileName(file?.name ?? null);
                    }
                  }}
                >
                  <input
                    id="resume-file"
                    type="file"
                    accept=".pdf,.docx"
                    {...fileInputRegistration}
                    className="sr-only"
                    aria-invalid={errors.resume ? true : undefined}
                    aria-describedby="resume-file-hint resume-file-error"
                  />
                  <label htmlFor="resume-file" className="block cursor-pointer">
                    <span className="block text-sm font-medium text-ink-muted mb-2">
                      Drag &amp; drop or browse files
                    </span>
                    <span className="block text-muted">Click or drag a PDF or DOCX file here</span>
                    <span id="resume-file-hint" className="block text-xs font-medium mt-2 text-accent">
                      Max 5 MB · PDF · DOCX
                    </span>
                  </label>
                </div>
                {selectedFileName && (
                  <p className="mt-2 text-sm text-ink-muted">Selected: {selectedFileName}</p>
                )}
                {errors.resume && (
                  <p id="resume-file-error" role="alert" className="mtg-field-error mt-2">
                    {errors.resume.message}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Uploading…' : 'Upload Resume'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setShowUpload(false);
                    setUploadError(null);
                    setSelectedFileName(null);
                    reset();
                  }}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
              </div>
              {uploadProgress > 0 && (
                <p className="text-xs text-muted">Uploading: {uploadProgress}%</p>
              )}
            </form>
          ) : (
            <div className="flex items-center justify-end">
              <Button variant="secondary" onClick={() => setShowUpload(true)}>
                Upload Resume
              </Button>
            </div>
          )}

          {uploadError && !showUpload && (
            <p role="alert" className="mt-2 text-sm text-error">
              {uploadError}
            </p>
          )}
        </Card>

        {loadError && (
          <Card className="mb-6 glass-card">
            <p role="alert" className="text-sm text-error">
              {loadError}
            </p>
          </Card>
        )}

        {/* Resume list section */}
        <Card className="mb-6 glass-card">
          <h2 className="text-xl font-semibold text-ink mb-3">Your Resumes</h2>
          {resumes.length === 0 ? (
            <EmptyState
              title="No resumes yet"
              description="Upload your first resume to get started."
            />
          ) : (
            <div className="space-y-3">
              {resumes.map((resume) => (
                <div key={resume.id} className="flex flex-wrap items-center gap-3">
                  <Card className="glass-card flex-1 min-w-0">
                    <div className="p-3">
                      <p className="font-medium text-ink truncate">{resume.display_name}</p>
                      <p className="text-xs text-muted">
                        {resume.file_type.toUpperCase()} · {formatFileSize(resume.file_size)}
                      </p>
                      <p className="text-xs text-muted">{resume.processing_status}</p>
                    </div>
                  </Card>
                  <div className="flex gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSelectedResume(resume);
                        setIsEditing(false);
                      }}
                    >
                      View
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setAnalysisResumeId(resume.id);
                        setAnalysisError(null);
                        document.getElementById('resume-analysis-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                    >
                      Analyze
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => askDeleteResume(resume)}>
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Resume details section (shown when a resume is selected) */}
        {selectedResume && (
          <Card className="glass-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl font-semibold text-ink mb-1 break-words">
                  {selectedResume.display_name}
                </h2>
                <p className="text-sm text-muted mb-2">
                  {selectedResume.file_type.toUpperCase()} ·{' '}
                  {formatFileSize(selectedResume.file_size)}
                </p>
                <p className="text-sm text-muted">
                  Submitted: {new Date(selectedResume.created_at).toLocaleDateString()}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`/resume/editor?resumeId=${encodeURIComponent(selectedResume.id)}`}
                  className="inline-flex items-center justify-center rounded-lg border border-border bg-white/90 px-3 py-2 text-sm font-medium text-ink hover:bg-surface-secondary transition-colors"
                >
                  Edit & Export
                </Link>
                <Button variant="secondary" size="sm" asChild>
                  <a
                    href={`${API_BASE_URL}/api/v1/resumes/${selectedResume.id}/download`}
                    download
                  >
                    Download original
                  </a>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditName(selectedResume.display_name);
                    setIsEditing(true);
                  }}
                  disabled={savingName}
                >
                  Rename
                </Button>
              </div>
            </div>

            {isEditing && (
              <div className="mt-4 rounded-lg border border-border p-3">
                <label htmlFor="resume-display-name" className="mtg-label">
                  Display name
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="resume-display-name"
                    type="text"
                    className="mtg-input flex-1 min-w-[12rem]"
                    value={editName}
                    maxLength={120}
                    onChange={(event) => setEditName(event.target.value)}
                    disabled={savingName}
                  />
                  <Button
                    size="sm"
                    loading={savingName}
                    onClick={() => void handleEditConfirm(selectedResume.id)}
                  >
                    Save name
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setIsEditing(false);
                      setEditName('');
                    }}
                    disabled={savingName}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            {/* Extracted text */}
            <div className="mt-5 mb-4">
              <h3 className="font-medium text-ink mb-2">Extracted Text</h3>
              {showExtracted &&
              (selectedResume.extracted_text || structuredData.professional_summary) ? (
                <p className="text-sm text-muted leading-relaxed whitespace-pre-line break-words">
                  {selectedResume.extracted_text || structuredData.professional_summary}
                </p>
              ) : (
                <p className="text-sm text-muted">
                  {selectedResume.processing_status === 'completed'
                    ? 'No text could be extracted from this resume.'
                    : 'No text extracted yet. The resume is being processed.'}
                </p>
              )}
              {selectedResume.processing_error && (
                <p role="alert" className="text-sm text-error mt-2">
                  {selectedResume.processing_error}
                </p>
              )}
            </div>

            {/* Structured information */}
            {showExtracted ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <p className="text-xs text-muted mb-1">Full Name</p>
                    <p className="font-medium text-ink">{structuredData.full_name || 'Not identified'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted mb-1">Email</p>
                    <p className="font-medium text-ink break-words">
                      {structuredData.email || 'Not identified'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted mb-1">Phone</p>
                    <p className="font-medium text-ink">{structuredData.phone || 'Not identified'}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted mb-1">Education</p>
                    <p className="text-sm text-ink-muted">
                      {structuredData.education.length
                        ? structuredData.education.join(', ')
                        : 'Not identified'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted mb-1">Skills</p>
                    <p className="text-sm text-ink-muted">
                      {structuredData.skills.length
                        ? structuredData.skills.join(', ')
                        : 'Not identified'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted mb-1">Work Experience</p>
                    <p className="text-sm text-ink-muted">
                      {structuredData.work_experience.length
                        ? structuredData.work_experience.join('. ')
                        : 'Not identified'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted mb-1">Projects</p>
                    <p className="text-sm text-ink-muted">
                      {structuredData.projects.length
                        ? structuredData.projects.join('. ')
                        : 'Not identified'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted mb-1">Certifications</p>
                    <p className="text-sm text-ink-muted">
                      {structuredData.certifications.length
                        ? structuredData.certifications.join(', ')
                        : 'Not identified'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted mb-1">Achievements</p>
                    <p className="text-sm text-ink-muted">
                      {structuredData.achievements.length
                        ? structuredData.achievements.join('. ')
                        : 'Not identified'}
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">Structured details are not available yet.</p>
            )}

            <div className="mt-4">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSelectedResume(null);
                  setIsEditing(false);
                }}
              >
                Close
              </Button>
            </div>
          </Card>
        )}

        {/* Analysis workspace */}
        <div id="resume-analysis-section">
        <Card className="glass-card mt-6">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Analysis</p>
              <h2 className="mt-2 text-xl font-semibold text-ink">Resume Analysis</h2>
              <p className="mt-1 text-sm text-muted">
                Run a resume-only review now. Job-description matching can be added when a job description is selected.
              </p>
            </div>
          </div>

          {resumes.length === 0 ? (
            <EmptyState
              title="Upload a resume to start analysis"
              description="Once you upload a resume, you can run an analysis and review strengths, gaps, and recommendations here."
            />
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end">
                <div>
                  <label htmlFor="analysis-resume" className="mtg-label">Resume</label>
                  <select
                    id="analysis-resume"
                    className="mtg-input"
                    value={analysisResumeId}
                    onChange={(e) => setAnalysisResumeId(e.target.value)}
                    disabled={analysisLoading}
                  >
                    <option value="">Select a resume</option>
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>{r.display_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="analysis-title" className="mtg-label">Analysis title (optional)</label>
                  <input
                    id="analysis-title"
                    className="mtg-input"
                    type="text"
                    maxLength={120}
                    placeholder={selectedAnalysisResume ? `${selectedAnalysisResume.display_name} review` : 'Resume review'}
                    value={analysisTitle}
                    onChange={(e) => setAnalysisTitle(e.target.value)}
                    disabled={analysisLoading}
                  />
                </div>
                <Button onClick={() => void handleRunAnalysis()} disabled={analysisLoading || !analysisResumeId}>
                  {analysisLoading ? 'Analyzing…' : 'Run analysis'}
                </Button>
              </div>

              {analysisError && (
                <p role="alert" className="text-sm text-error">{analysisError}</p>
              )}

              {analysisResult && (
                <div className="rounded-xl border border-border/60 bg-white/40 p-4 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-ink">{analysisResult.title || 'Resume Analysis'}</p>
                      <p className="text-xs text-muted">
                        {new Date(analysisResult.created_at).toLocaleString()}
                        {analysisResult.job_description_id ? ' · Job description match' : ' · Resume-only review'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted">{scoreLabel}</p>
                      <p className="text-2xl font-semibold text-ink">
                        {typeof analysisResult.compatibility_score === 'number' ? `${Math.round(analysisResult.compatibility_score)}%` : '—'}
                      </p>
                    </div>
                  </div>

                  {Array.isArray(analysisResult.resume_strengths) && analysisResult.resume_strengths.length > 0 && (
                    <div>
                      <h3 className="text-sm font-medium text-ink mb-2">Strengths</h3>
                      <ul className="list-disc pl-5 text-sm text-muted space-y-1">
                        {analysisResult.resume_strengths.map((s, i) => <li key={`${s}-${i}`}>{s}</li>)}
                      </ul>
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-3">
                    <div>
                      <h3 className="text-sm font-medium text-ink mb-2">Matched skills</h3>
                      <p className="text-sm text-muted break-words">{(analysisResult.skill_matches?.matched ?? []).join(', ') || 'None identified'}</p>
                    </div>
                    <div>
                      <h3 className="text-sm font-medium text-ink mb-2">Partial matches</h3>
                      <p className="text-sm text-muted break-words">{(analysisResult.skill_matches?.partial ?? []).join(', ') || 'None'}</p>
                    </div>
                    <div>
                      <h3 className="text-sm font-medium text-ink mb-2">Missing skills</h3>
                      <p className="text-sm text-muted break-words">{(analysisResult.skill_matches?.missing ?? []).join(', ') || 'None'}</p>
                    </div>
                  </div>

                  {analysisResult.keyword_analysis && (analysisResult.keyword_analysis.found?.length || analysisResult.keyword_analysis.missing?.length) ? (
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <h3 className="text-sm font-medium text-ink mb-2">Keywords found</h3>
                        <p className="text-sm text-muted break-words">{(analysisResult.keyword_analysis.found ?? []).join(', ') || 'None'}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-ink mb-2">Missing keywords</h3>
                        <p className="text-sm text-muted break-words">{(analysisResult.keyword_analysis.missing ?? []).join(', ') || 'None'}</p>
                      </div>
                    </div>
                  ) : null}

                  {Array.isArray(analysisResult.improvement_recommendations) && analysisResult.improvement_recommendations.length > 0 && (
                    <div>
                      <h3 className="text-sm font-medium text-ink mb-2">Recommendations</h3>
                      <div className="space-y-2">
                        {analysisResult.improvement_recommendations.map((rec, i) => (
                          <div key={`${rec.title ?? 'rec'}-${i}`} className="rounded-lg border border-border/50 p-3">
                            <p className="text-sm font-medium text-ink">{rec.title || 'Recommendation'}</p>
                            {rec.description && <p className="text-sm text-muted mt-1">{rec.description}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-3 mb-2">
                  <h3 className="text-sm font-medium text-ink">Analysis history</h3>
                  <Button variant="secondary" size="sm" onClick={() => void loadAnalysisHistory()} disabled={historyLoading}>
                    {historyLoading ? 'Refreshing…' : 'Refresh'}
                  </Button>
                </div>
                {historyError ? (
                  <p role="alert" className="text-sm text-error">{historyError}</p>
                ) : historyLoading && analysisHistory.length === 0 ? (
                  <p className="text-sm text-muted">Loading analyses…</p>
                ) : analysisHistory.length === 0 ? (
                  <p className="text-sm text-muted">No analyses yet. Run your first resume analysis above.</p>
                ) : (
                  <div className="space-y-2">
                    {analysisHistory.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => void handleOpenAnalysis(a.id)}
                        className="w-full text-left rounded-lg border border-border/50 p-3 hover:bg-white/40 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink truncate">{a.title || 'Resume Analysis'}</p>
                            <p className="text-xs text-muted">
                              {new Date(a.created_at).toLocaleString()}
                              {a.job_description_id ? ' · Job match' : ' · Resume-only'}
                            </p>
                          </div>
                          <span className="text-sm font-semibold text-ink shrink-0">
                            {typeof a.compatibility_score === 'number' ? `${Math.round(a.compatibility_score)}%` : '—'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>

        {/* Rewrite workflow (existing backend rewrite endpoints) */}
        <Card className="mt-6 glass-card">
          <h2 className="text-xl font-semibold text-ink mb-2">Resume rewrite suggestions</h2>
          <p className="text-sm text-muted mb-4">
            Generate a deterministic rewrite suggestion for a resume section using the existing backend rewrite service. Select an existing analysis for job-context/ATS guidance when available. Suggestions are estimates and may need editing; they do not guarantee passing an employer ATS.
          </p>

          {resumes.length === 0 ? (
            <p className="text-sm text-muted">Upload a resume first to generate rewrite suggestions.</p>
          ) : (
            <div className="space-y-5">
              <form onSubmit={handleGenerateRewrite} className="grid gap-3 md:grid-cols-2">
                <div>
                  <label htmlFor="rewrite-resume" className="mtg-label">Resume to rewrite</label>
                  <select id="rewrite-resume" className="mtg-select" value={rewriteResumeId} onChange={(e) => setRewriteResumeId(e.target.value)} disabled={rewriteLoading}>
                    <option value="">Select a resume</option>
                    {resumes.map((r) => <option key={r.id} value={r.id}>{r.display_name}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="rewrite-section" className="mtg-label">Section to rewrite</label>
                  <select id="rewrite-section" className="mtg-select" value={rewriteSection} onChange={(e) => setRewriteSection(e.target.value)} disabled={rewriteLoading}>
                    {REWRITE_SECTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="rewrite-analysis" className="mtg-label">Target context (optional)</label>
                  <select id="rewrite-analysis" className="mtg-select" value={rewriteAnalysisId} onChange={(e) => setRewriteAnalysisId(e.target.value)} disabled={rewriteLoading}>
                    <option value="">No analysis context (generic rewrite)</option>
                    {analysisHistory
                      .filter((a) => !rewriteResumeId || a.resume_id === rewriteResumeId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {(a.title || 'Analysis')} — {new Date(a.created_at).toLocaleDateString()}{a.job_description_id ? ' (job match)' : ' (resume-only)'}
                        </option>
                      ))}
                  </select>
                  <p className="text-xs text-muted mt-1">Uses an existing saved analysis for job/keyword context when available. Raw job-description text input is not supported by the current rewrite API.</p>
                </div>
                <div className="md:col-span-2 flex gap-2">
                  <Button type="submit" disabled={rewriteLoading || !rewriteResumeId}>
                    {rewriteLoading ? 'Generating…' : 'Generate rewrite'}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => void loadRewriteHistory()} disabled={rewriteHistoryLoading}>
                    {rewriteHistoryLoading ? 'Refreshing…' : 'Refresh history'}
                  </Button>
                </div>
              </form>

              {rewriteError && <p role="alert" className="text-sm text-error">{rewriteError}</p>}

              {rewriteResult && (
                <div className="rounded-xl border border-border/60 bg-white/40 p-4 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-ink">Rewrite suggestion</p>
                      <p className="text-xs text-muted">
                        {REWRITE_SECTIONS.find(s => s.value === rewriteResult.section)?.label || rewriteResult.section}
                        {rewriteResult.job_title ? ` · Target: ${rewriteResult.job_title}` : ''}
                        {typeof rewriteResult.compatibility_score === 'number' ? ` · ATS/compatibility estimate: ${Math.round(rewriteResult.compatibility_score)}%` : ''}
                      </p>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full border ${rewriteAccepted ? 'border-green-400/40 text-green-700' : 'border-border text-muted'}`}>
                      {rewriteAccepted ? 'Accepted (editable)' : 'Not accepted'}
                    </span>
                  </div>

                  {(() => {
                    const ctx = analysisHistory.find((a) => a.id === rewriteAnalysisId) || analysisResult;
                    const missing = ctx?.keyword_analysis?.missing ?? [];
                    const strengths = ctx?.resume_strengths ?? [];
                    const recs = ctx?.improvement_recommendations ?? [];
                    const hasGuidance = missing.length > 0 || strengths.length > 0 || recs.length > 0 || typeof ctx?.compatibility_score === 'number';
                    if (!hasGuidance) return null;
                    return (
                      <div className="rounded-lg border border-border/40 p-3 space-y-2">
                        <p className="text-sm font-medium text-ink">ATS / gap guidance (from selected analysis)</p>
                        {typeof ctx?.compatibility_score === 'number' && <p className="text-xs text-muted">Compatibility score (estimate): {Math.round(ctx.compatibility_score)}%</p>}
                        {missing.length > 0 && <p className="text-sm text-muted"><span className="font-medium text-ink">Missing keywords:</span> {missing.join(', ')}</p>}
                        {strengths.length > 0 && <p className="text-sm text-muted"><span className="font-medium text-ink">Strengths:</span> {strengths.join(', ')}</p>}
                        {recs.length > 0 && (
                          <div>
                            <p className="text-sm font-medium text-ink">Recommendations</p>
                            <ul className="list-disc list-inside text-sm text-muted">
                              {recs.slice(0, 4).map((r, i) => <li key={`${r.title || 'rec'}-${i}`}>{r.title || r.description || 'Recommendation'}</li>)}
                            </ul>
                          </div>
                        )}
                        <p className="text-xs text-muted">ATS scores/gaps are estimates from backend analysis, not a guarantee of passing employer screening.</p>
                      </div>
                    );
                  })()}

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="mtg-label">Original</label>
                      <textarea className="mtg-input min-h-[180px]" value={rewriteResult.original_content} readOnly aria-label="Original section content" />
                    </div>
                    <div>
                      <label htmlFor="rewrite-draft" className="mtg-label">Rewritten suggestion (editable before accept/save)</label>
                      <textarea id="rewrite-draft" className="mtg-input min-h-[180px]" value={rewriteDraft} onChange={(e) => setRewriteDraft(e.target.value)} aria-label="Rewritten section content" />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button type="button" onClick={handleAcceptRewrite} disabled={!rewriteResult}>Accept rewrite</Button>
                    <Button type="button" variant="secondary" onClick={handleRejectRewrite}>Reject / reset</Button>
                    <Button type="button" variant="secondary" onClick={() => void handleSaveAcceptedRewriteAsVersion()} disabled={!rewriteAccepted || rewriteSavingVersion}>
                      {rewriteSavingVersion ? 'Saving version…' : 'Save accepted as new version'}
                    </Button>
                  </div>
                  <p className="text-xs text-muted">
                    Accepting does not overwrite your original resume or existing versions. Saving creates a new resume version. For “Professional summary”, the accepted text is saved to the version summary field; other sections are saved in version content as accepted rewrite data (editor field mapping is limited by current content schema).
                  </p>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-3 mb-2">
                  <h3 className="text-sm font-medium text-ink">Rewrite history</h3>
                </div>
                {rewriteHistoryError ? (
                  <p role="alert" className="text-sm text-error">{rewriteHistoryError}</p>
                ) : rewriteHistoryLoading && rewriteHistory.length === 0 ? (
                  <p className="text-sm text-muted">Loading rewrite history…</p>
                ) : rewriteHistory.length === 0 ? (
                  <p className="text-sm text-muted">No rewrite suggestions yet.</p>
                ) : (
                  <div className="space-y-2">
                    {rewriteHistory.filter((r) => !rewriteResumeId || r.resume_id === rewriteResumeId).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => { setRewriteResult(r); setRewriteDraft(r.rewritten_content || ''); setRewriteAccepted(false); setRewriteError(null); }}
                        className="w-full text-left rounded-lg border border-border/50 p-3 hover:bg-white/40 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink truncate">{REWRITE_SECTIONS.find(s => s.value === r.section)?.label || r.section}</p>
                            <p className="text-xs text-muted">{new Date(r.created_at).toLocaleString()}{r.job_title ? ` · ${r.job_title}` : ''}</p>
                          </div>
                          <span className="text-xs text-muted shrink-0">View</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
        </div>

        {/* Delete confirmation */}
        {showDeleteConfirm && selectedResume && (
          <Card className="glass-card glass-card-bordered mt-6">
            <h3 className="font-medium text-ink mb-3">Delete Resume</h3>
            <p className="text-sm text-muted mb-4">
              Are you sure you want to delete {selectedResume.display_name}?
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1"
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => void confirmDeleteResume(selectedResume.id)}
                className="flex-1"
                loading={deleting}
              >
                Delete
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};
