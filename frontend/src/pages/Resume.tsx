import { useEffect, useState } from 'react';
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
