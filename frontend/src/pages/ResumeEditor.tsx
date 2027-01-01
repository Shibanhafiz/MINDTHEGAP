import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { ApiError } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../hooks/useAuth';
import { toast } from '../components/ui/useToast';

interface PersonalInfo {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
}

interface Education {
  institution: string;
  degree: string;
  field_of_study: string;
  start_date: string;
  end_date: string;
  description: string;
}

interface Experience {
  job_title: string;
  company: string;
  start_date: string;
  end_date: string | null;
  current: boolean;
  description: string;
}

interface Project {
  name: string;
  description: string;
  technologies: string;
  project_url: string;
  github_url: string;
}

interface Skill {
  name: string;
  category: 'technical' | 'other';
}

interface EditorState {
  personalInfo: PersonalInfo;
  summary: string;
  experiences: Experience[];
  educations: Education[];
  projects: Project[];
  skills: Skill[];
}

const nextVersionNumber = (versions: Array<{ version_number?: number; version?: number }>) =>
  Math.max(0, ...versions.map((v) => Number(v.version_number ?? v.version) || 0)) + 1;

export const ResumeEditor = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const requestedResumeId = searchParams.get('resumeId');

  // State for editor
  const [showSetup, setShowSetup] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showVersionManagement, setShowVersionManagement] = useState(false);
  const [loadingResumes, setLoadingResumes] = useState(false);
  const [resumeLoadError, setResumeLoadError] = useState<string | null>(null);
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);

  // Editor state
  const [values, setValues] = useState<EditorState>({
    personalInfo: {
      full_name: '',
      email: '',
      phone: '',
      location: '',
      linkedin_url: '',
      github_url: '',
      portfolio_url: '',
    },
    summary: '',
    experiences: [],
    educations: [],
    projects: [],
    skills: [],
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Resume state
  const [resumes, setResumes] = useState<Array<{ id: string; display_name: string; file_type?: string }>>([]);
  const [selectedResume, setSelectedResume] = useState<{ id: string; display_name: string; file_type?: string } | null>(null);

  // Template state
  const [selectedTemplate, setSelectedTemplate] = useState<'professional' | 'modern' | 'minimal'>('professional');
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [previewCss, setPreviewCss] = useState<string>('');
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Version management state
  const [versions, setVersions] = useState<Array<{ id: string; name: string; version: number; version_number?: number; created_at: string; template?: string; content?: unknown }>>([]);
  const [editingVersion, setEditingVersion] = useState<{ id: string | null; version: number } | null>(null);
  const [_newVersionName, _setNewVersionName] = useState<string>('');
  const [versionsError, setVersionsError] = useState<string | null>(null);
  const [versionStorageUnavailable, setVersionStorageUnavailable] = useState(false);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isLoadingVersion, setIsLoadingVersion] = useState(false);
  const [acceptedRewrites, setAcceptedRewrites] = useState<Record<string, Record<string, unknown>>>({});

  const acceptedRewriteNotes = useMemo(() => {
    const labels: Record<string, string> = {
      professional_summary: 'Professional summary',
      work_experience: 'Work experience',
      project_descriptions: 'Project descriptions',
      skills: 'Skills',
      achievements: 'Achievements',
      certifications_education: 'Certifications / education',
    };
    return Object.entries(acceptedRewrites).map(([key, value]) => ({
      section: labels[key] || key,
      key,
      content: typeof value?.rewritten_content === 'string' ? value.rewritten_content : '',
    })).filter((note) => note.content.trim());
  }, [acceptedRewrites]);
  const [appliedRewriteKeys, setAppliedRewriteKeys] = useState<Record<string, boolean>>({});
  const [rewriteApplyTarget, setRewriteApplyTarget] = useState<Record<string, string>>({});

  // Load resumes
  useEffect(() => {
    if (!user) return;
    async function fetchResumes() {
      try {
        setLoadingResumes(true);
        setResumeLoadError(null);
        const response = await api.get<Array<{ id: string; display_name: string; file_type?: string }>>('/api/v1/resumes/');
        const list = Array.isArray(response) ? response : [];
        setResumes(list);

        if (requestedResumeId) {
          const match = list.find((r) => r.id === requestedResumeId) ?? null;
          if (match) {
            setSelectedResume((prev) => (prev?.id === match.id ? prev : match));
            setDeepLinkNotice(null);
          } else {
            setDeepLinkNotice('The requested resume was not found. You can select another resume below.');
          }
        }
      } catch (err) {
        console.error('Failed to fetch resumes:', err);
        setResumeLoadError(err instanceof Error ? err.message : 'Failed to load resumes.');
      } finally {
        setLoadingResumes(false);
      }
    }
    fetchResumes();
  }, [user, requestedResumeId]);

  // Load versions for selected resume
  useEffect(() => {
    if (!selectedResume) {
      setVersions([]);
      setVersionsError(null);
      setVersionStorageUnavailable(false);
      return;
    }
    const resumeId = selectedResume.id;
    setPreviewHtml('');
    setPreviewCss('');
    setPreviewError(null);
    async function fetchVersions() {
      try {
        setVersionsError(null);
        const response = await api.get<Array<{ id: string; name: string; version: number; version_number?: number; created_at: string; template?: string; content?: unknown }>>(
          `/api/v1/resume-versions/?resume_id=${encodeURIComponent(resumeId)}`
        );
        setVersions(Array.isArray(response) ? response : []);
        setVersionStorageUnavailable(false);
      } catch (err: any) {
        if (err instanceof ApiError && err.status === 503) {
          setVersionStorageUnavailable(true);
          setVersions([]);
          setVersionsError('Resume version storage is not available yet (migration pending). Local editing still works, but saving/loading versions and exports are unavailable.');
          return;
        }
        console.error('Failed to fetch versions:', err);
        setVersionsError(err?.message || 'Failed to load versions.');
      }
    }
    fetchVersions();
  }, [selectedResume]);

  // Switch template and update preview
  const switchTemplate = (template: 'professional' | 'modern' | 'minimal') => {
    setSelectedTemplate(template);
    generatePreview(template);
  };

  // Generate preview based on template
  const asString = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
  const normalizeVersionContent = (raw: unknown): EditorState | null => {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const pi = (obj.personalInfo ?? obj.personal_info ?? {}) as Record<string, unknown>;
    const experiences = Array.isArray(obj.experiences) ? obj.experiences : [];
    const educations = Array.isArray(obj.educations) ? obj.educations : [];
    const projects = Array.isArray(obj.projects) ? obj.projects : [];
    const skills = Array.isArray(obj.skills) ? obj.skills : [];
    return {
      personalInfo: {
        full_name: asString(pi.full_name),
        email: asString(pi.email),
        phone: asString(pi.phone),
        location: asString(pi.location),
        linkedin_url: asString(pi.linkedin_url),
        github_url: asString(pi.github_url),
        portfolio_url: asString(pi.portfolio_url),
      },
      summary: asString(obj.summary),
      experiences: experiences.map((e) => {
        const item = (e ?? {}) as Record<string, unknown>;
        return {
          job_title: asString(item.job_title),
          company: asString(item.company),
          start_date: asString(item.start_date),
          end_date: item.end_date == null ? null : asString(item.end_date),
          current: Boolean(item.current),
          description: asString(item.description),
        };
      }),
      educations: educations.map((e) => {
        const item = (e ?? {}) as Record<string, unknown>;
        return {
          institution: asString(item.institution),
          degree: asString(item.degree),
          field_of_study: asString(item.field_of_study),
          start_date: asString(item.start_date),
          end_date: asString(item.end_date),
          description: asString(item.description),
        };
      }),
      projects: projects.map((e) => {
        const item = (e ?? {}) as Record<string, unknown>;
        return {
          name: asString(item.name),
          description: asString(item.description),
          technologies: asString(item.technologies),
          project_url: asString(item.project_url),
          github_url: asString(item.github_url),
        };
      }),
      skills: skills.map((e) => {
        const item = (e ?? {}) as Record<string, unknown>;
        const category = item.category === 'other' ? 'other' : 'technical';
        return { name: asString(item.name), category: category as 'technical' | 'other' };
      }),
    };
  };

  const loadVersionIntoEditor = async (versionId: string) => {
    if (!selectedResume) return;
    if (isDirty && !window.confirm('You have unsaved editor changes. Loading a saved version will replace them. Continue?')) {
      return;
    }
    const previous = { values, selectedTemplate, activeVersionId, showEditor, showSetup, showVersionManagement, acceptedRewrites, appliedRewriteKeys, rewriteApplyTarget };
    try {
      setIsLoadingVersion(true);
      const full = await api.get<{
        id: string;
        name: string;
        content: unknown;
        template?: string | null;
        version_number?: number;
      }>(`/api/v1/resume-versions/${versionId}`);

      const rawContent = typeof full.content === 'string' ? JSON.parse(full.content) : full.content;
      const normalized = normalizeVersionContent(rawContent);
      if (!normalized) throw new Error('Invalid version content');

      const rawObj = (rawContent && typeof rawContent === 'object') ? (rawContent as Record<string, unknown>) : null;
      const ar = rawObj?.accepted_rewrites;
      const loadedRewrites: Record<string, Record<string, unknown>> = {};
      if (ar && typeof ar === 'object') {
        for (const [section, val] of Object.entries(ar as Record<string, unknown>)) {
          if (val && typeof val === 'object') {
            loadedRewrites[section] = val as Record<string, unknown>;
          }
        }
      }

      setValues(normalized);
      setAcceptedRewrites(loadedRewrites);
      setAppliedRewriteKeys({});
      setRewriteApplyTarget({});
      if (full.template === 'modern' || full.template === 'minimal' || full.template === 'professional') {
        setSelectedTemplate(full.template);
      }
      setActiveVersionId(full.id);
      setIsDirty(false);
      setShowSetup(false);
      setShowEditor(true);
      toast({
        title: 'Version loaded',
        description: `Loaded version "${full.name}" into the editor.`,
        status: 'success',
        duration: 3000,
      });
    } catch {
      // Preserve current editor state on failure.
      setValues(previous.values);
      setSelectedTemplate(previous.selectedTemplate);
      setActiveVersionId(previous.activeVersionId);
      setShowEditor(previous.showEditor);
      setShowSetup(previous.showSetup);
      setShowVersionManagement(previous.showVersionManagement);
      setAcceptedRewrites(previous.acceptedRewrites);
      setAppliedRewriteKeys(previous.appliedRewriteKeys);
      setRewriteApplyTarget(previous.rewriteApplyTarget);
      toast({
        title: 'Error',
        description: 'Could not load the selected version. Your current editor content was kept.',
        status: 'error',
        duration: 4000,
      });
    } finally {
      setIsLoadingVersion(false);
    }
  };

  const markRewriteApplied = (key: string) => {
    setAppliedRewriteKeys((prev) => ({ ...prev, [key]: true }));
    setAcceptedRewrites((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const applyAcceptedRewrite = (note: { section: string; key: string; content: string }) => {
    const key = note.key;
    if (key === 'professional_summary') {
      if (!window.confirm('Apply this rewrite to Professional Summary? This will replace the current summary in the editor (you can still cancel by not saving).')) return;
      setValues((prev) => ({ ...prev, summary: note.content }));
      markRewriteApplied(key);
      setIsDirty(true);
      toast({ title: 'Rewrite applied', description: 'Professional summary updated in editor. Save a new version when ready.', status: 'success', duration: 3000 });
      return;
    }

    if (key === 'work_experience') {
      const idx = Number(rewriteApplyTarget[key] ?? '');
      if (!Number.isInteger(idx) || idx < 0 || idx >= values.experiences.length) {
        toast({ title: 'Select an experience entry', description: 'Choose which existing experience description to update.', status: 'info', duration: 3500 });
        return;
      }
      if (!window.confirm(`Apply this rewrite to Work Experience #${idx + 1} description? This replaces only that description.`)) return;
      setValues((prev) => ({ ...prev, experiences: prev.experiences.map((item, i) => i === idx ? { ...item, description: note.content } : item) }));
      markRewriteApplied(key);
      setIsDirty(true);
      toast({ title: 'Rewrite applied', description: 'Selected experience description updated. Save a new version when ready.', status: 'success', duration: 3000 });
      return;
    }

    if (key === 'project_descriptions') {
      const idx = Number(rewriteApplyTarget[key] ?? '');
      if (!Number.isInteger(idx) || idx < 0 || idx >= values.projects.length) {
        toast({ title: 'Select a project', description: 'Choose which existing project description to update.', status: 'info', duration: 3500 });
        return;
      }
      if (!window.confirm(`Apply this rewrite to Project #${idx + 1} description? This replaces only that description.`)) return;
      setValues((prev) => ({ ...prev, projects: prev.projects.map((item, i) => i === idx ? { ...item, description: note.content } : item) }));
      markRewriteApplied(key);
      setIsDirty(true);
      toast({ title: 'Rewrite applied', description: 'Selected project description updated. Save a new version when ready.', status: 'success', duration: 3000 });
      return;
    }

    if (key === 'certifications_education') {
      const idx = Number(rewriteApplyTarget[key] ?? '');
      if (!Number.isInteger(idx) || idx < 0 || idx >= values.educations.length) {
        toast({ title: 'Select an education entry', description: 'Choose which existing education description to update.', status: 'info', duration: 3500 });
        return;
      }
      if (!window.confirm(`Apply this rewrite to Education #${idx + 1} description? This replaces only that description.`)) return;
      setValues((prev) => ({ ...prev, educations: prev.educations.map((item, i) => i === idx ? { ...item, description: note.content } : item) }));
      markRewriteApplied(key);
      setIsDirty(true);
      toast({ title: 'Rewrite applied', description: 'Selected education description updated. Save a new version when ready.', status: 'success', duration: 3000 });
      return;
    }

    // skills / achievements (and any unknown): manual-review only
    toast({ title: 'Manual review required', description: 'This section cannot be safely auto-applied to structured fields. Copy/edit manually where appropriate.', status: 'info', duration: 4000 });
  };

  const generatePreview = async (template: 'professional' | 'modern' | 'minimal') => {
    if (!selectedResume) return;
    if (isDirty) {
      const msg = 'Save your changes as a version before previewing/exporting. Preview and export use saved version content.';
      setPreviewError(msg);
      setShowPreview(true); // allow access to Version History/save controls
      toast({ title: 'Save version first', description: msg, status: 'info', duration: 4500 });
      return;
    }
    try {
      setPreviewError(null);
      const versionQuery = activeVersionId ? `&version_id=${encodeURIComponent(activeVersionId)}` : '';
      const response = await api.get<{ html: string; css: string; template?: string }>(
        `/api/v1/resume-preview?resume_id=${encodeURIComponent(selectedResume.id)}&template=${encodeURIComponent(template)}${versionQuery}`
      );
      setPreviewHtml(response.html || '');
      setPreviewCss(response.css || '');
      setShowPreview(true);
    } catch (err: any) {
      console.error('Failed to generate preview:', err);
      const msg = err instanceof ApiError && err.status === 503
        ? 'Preview is unavailable because resume version storage migration is pending.'
        : (err?.message || 'Failed to generate preview.');
      setPreviewError(msg);
      setShowPreview(true);
      toast({ title: 'Preview unavailable', description: msg, status: 'error', duration: 5000 });
    }
  };

  // Handle form submit - save editor content as a version
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResume) return;
    if (versionStorageUnavailable) {
      toast({
        title: 'Version storage unavailable',
        description: 'Resume version storage migration is pending. You can still edit locally, but saving versions is unavailable.',
        status: 'error',
        duration: 5000,
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const { personalInfo, ...structuredFields } = values;
      const savedContent = {
        personal_info: personalInfo,
        ...structuredFields,
        ...(Object.keys(acceptedRewrites).length > 0 ? { accepted_rewrites: acceptedRewrites } : {}),
      };
      const created = await api.post<{ id?: string; version_number?: number }>('/api/v1/resume-versions/', {
        resume_id: selectedResume.id,
        name: `Edited Resume - ${new Date().toLocaleDateString()}`,
        description: 'Editor-saved version',
        content: JSON.stringify(savedContent),
        template: selectedTemplate,
        version_number: nextVersionNumber(versions),
        is_default: false,
      });
      if (created?.id) setActiveVersionId(created.id);
      setIsDirty(false);
      setShowEditor(false);
      setShowVersionManagement(true);
      const refreshed = await api.get<Array<{ id: string; name: string; version: number; version_number?: number; created_at: string; template?: string; content?: unknown }>>(
        `/api/v1/resume-versions/?resume_id=${encodeURIComponent(selectedResume.id)}`
      );
      setVersions(Array.isArray(refreshed) ? refreshed : []);
      toast({
        title: 'Version saved',
        description: 'Your resume version has been saved.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: any) {
      const msg = err instanceof ApiError && err.status === 503
        ? 'Resume version storage is unavailable (migration pending).'
        : (err?.message || 'Please try again.');
      toast({
        title: 'Save failed',
        description: msg,
        status: 'error',
        duration: 5000,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete a version
  const _deleteVersion = async (versionId: string) => {
    if (!selectedResume) return;
    try {
      await api.delete(`/api/v1/resume-versions/${versionId}`);
      const refreshed = await api.get<Array<{ id: string; name: string; version: number; version_number?: number; created_at: string; template?: string; content?: unknown }>>(
        `/api/v1/resume-versions/?resume_id=${encodeURIComponent(selectedResume.id)}`
      );
      setVersions(Array.isArray(refreshed) ? refreshed : []);
      toast({
        title: 'Version deleted',
        description: 'The resume version has been deleted.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: any) {
      const msg = err instanceof ApiError && err.status === 503
        ? 'Resume version storage is unavailable (migration pending).'
        : (err?.message || 'Please try again.');
      toast({ title: 'Delete failed', description: msg, status: 'error', duration: 5000 });
    }
  };

  // Export as PDF
  const exportPdf = async () => {
    if (!selectedResume) return;
    if (isDirty) {
      toast({ title: 'Save version first', description: 'Save your changes as a version before exporting so the export matches your intended content.', status: 'info', duration: 4500 });
      return;
    }
    try {
      const response = await api.post<Blob>('/api/v1/resume-export/export/pdf', {
        resume_id: selectedResume.id,
        template: selectedTemplate,
        ...(activeVersionId ? { version_id: activeVersionId } : {}),
      }, { responseType: 'blob' });
      const blob = response as unknown as Blob;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `resume-${new Date().toISOString().split('T')[0]}.pdf`;
      document.body.append(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({
        title: 'PDF exported',
        description: activeVersionId ? 'Exported the selected saved version as PDF.' : 'Your resume has been exported as PDF.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: any) {
      const msg = err instanceof ApiError && err.status === 503
        ? 'Export is unavailable because resume version storage migration is pending.'
        : (err?.message || 'Please try again.');
      toast({ title: 'PDF export failed', description: msg, status: 'error', duration: 5000 });
    }
  };

  // Export as DOCX
  const exportDocx = async () => {
    if (!selectedResume) return;
    if (isDirty) {
      toast({ title: 'Save version first', description: 'Save your changes as a version before exporting so the export matches your intended content.', status: 'info', duration: 4500 });
      return;
    }
    try {
      const response = await api.post<Blob>('/api/v1/resume-export/export/docx', {
        resume_id: selectedResume.id,
        template: selectedTemplate,
        ...(activeVersionId ? { version_id: activeVersionId } : {}),
      }, { responseType: 'blob' });
      const blob = response as unknown as Blob;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `resume-${new Date().toISOString().split('T')[0]}.docx`;
      document.body.append(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({
        title: 'DOCX exported',
        description: activeVersionId ? 'Exported the selected saved version as DOCX.' : 'Your resume has been exported as DOCX.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: any) {
      const msg = err instanceof ApiError && err.status === 503
        ? 'Export is unavailable because resume version storage migration is pending.'
        : (err?.message || 'Please try again.');
      toast({ title: 'DOCX export failed', description: msg, status: 'error', duration: 5000 });
    }
  };

  void _deleteVersion;
  void _newVersionName;
  void _setNewVersionName;

  // Personal info display
  const personalDisplay = selectedResume
    ? `${selectedResume.display_name} (${(selectedResume.file_type || 'file').toUpperCase()})`
    : 'No resume selected';

  return (
    <div className="min-h-screen bg-background">
      <main className="pt-4 lg:pt-6">
        <nav className="border-b border-border/50 mb-4">
          <div className="max-w-7xl mx-auto px-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link to="/resume" className="text-sm text-accent-hover hover:underline">← Back to Resume</Link>
                <h1 className="text-2xl font-semibold text-ink mt-1">
                  {showSetup ? 'Resume Editor' : showEditor ? 'Resume Editor' : showPreview ? 'Preview' : 'Version Management'}
                </h1>
              </div>
              {showSetup && (
                <button
                  onClick={() => setShowSetup(false)}
                  className="text-sm text-accent-hover hover:underline"
                >
                  Get Started
                </button>
              )}
              {showEditor && (
                <button
                  onClick={() => setShowEditor(false)}
                  className="text-sm text-accent-hover hover:underline"
                >
                  Back
                </button>
              )}
              {showPreview && (
                <button
                  onClick={() => setShowPreview(false)}
                  className="text-sm text-accent-hover hover:underline"
                >
                  Back
                </button>
              )}
              {showVersionManagement && (
                <button
                  onClick={() => setShowVersionManagement(false)}
                  className="text-sm text-accent-hover hover:underline"
                >
                  Back
                </button>
              )}
            </div>
          </div>
        </nav>

        {/* ============= A. SETUP ============= */}
        {showSetup && (
          <Card className="glass-card mb-6">
            <h2 className="text-xl font-semibold text-ink mb-3">Resume Editor</h2>

            <p className="text-sm text-muted mb-4">
              Build and customize your professional resume. Select a resume to get started.
            </p>

            {deepLinkNotice && (
              <p role="alert" className="text-sm text-error mb-3">{deepLinkNotice}</p>
            )}
            {resumeLoadError && (
              <p role="alert" className="text-sm text-error mb-3">{resumeLoadError}</p>
            )}
            {versionStorageUnavailable && (
              <p role="status" className="text-sm text-muted mb-3">
                Version save/load and export depend on resume version storage (migration pending). You can still edit content locally.
              </p>
            )}

            {loadingResumes ? (
              <p className="text-sm text-muted">Loading resumes...</p>
            ) : resumes.length === 0 ? (
              <EmptyState
                title="No resumes uploaded"
                description="Upload a resume first via the Resume page."
              >
              </EmptyState>
            ) : (
              <div className="space-y-4">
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
                      <p className="text-xs text-muted">{(resume.file_type || 'file').toUpperCase()} resume</p>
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

            {selectedResume && (
              <div className="glass-card mt-4">
                <h3 className="text-sm font-medium text-ink-muted mb-2">Selected Resume</h3>
                <p className="text-muted">{personalDisplay}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="primary" onClick={() => { setShowSetup(false); setShowEditor(true); }}>Open Editor</Button>
                  <Button variant="secondary" onClick={() => { void generatePreview(selectedTemplate); }}>Preview & Export</Button>
                </div>
              </div>
            )}

            {!selectedResume && (
              <Button variant="primary" onClick={() => setShowSetup(false)} disabled={resumes.length === 0}>
                Continue with Selected Resume
              </Button>
            )}
          </Card>
        )}

        {/* ============= B. EDITOR ============= */}
        {showEditor && selectedResume && (
          <Card className="glass-card mb-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="text-xl font-semibold text-ink">Resume Editor</h2>
                {activeVersionId && <p className="text-xs text-muted mt-1">Loaded saved version{isDirty ? ' (unsaved edits)' : ''}.</p>}
                {!activeVersionId && isDirty && <p className="text-xs text-muted mt-1">Unsaved edits.</p>}
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => { void generatePreview(selectedTemplate); }}>Preview & Export</Button>
                <Button variant="secondary" size="sm" onClick={() => setShowVersionManagement(true)}>Version History</Button>
              </div>
            </div>

            <form
              onSubmit={onSubmit}
              className="space-y-6"
              onInputCapture={() => { if (!isLoadingVersion) setIsDirty(true); }}
              onChangeCapture={() => { if (!isLoadingVersion) setIsDirty(true); }}
            >
              {/* Personal Information Section */}
              <div className="glass-card p-6 mb-6">
                <h3 className="text-sm font-medium text-ink-muted mb-3">Personal Information</h3>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-accent-hover hover:underline">Full Name</label>
                    <input
                      value={values.personalInfo.full_name}
                      onChange={(e) => setValues(prev => ({ ...prev, personalInfo: { ...prev.personalInfo, full_name: e.target.value } }))}
                      className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                      placeholder="Full name"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-accent-hover hover:underline">Email</label>
                    <input
                      type="email"
                      value={values.personalInfo.email}
                      onChange={(e) => setValues(prev => ({ ...prev, personalInfo: { ...prev.personalInfo, email: e.target.value } }))}
                      className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                      placeholder="email@example.com"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-accent-hover hover:underline">Phone</label>
                    <input
                      type="tel"
                      value={values.personalInfo.phone}
                      onChange={(e) => setValues(prev => ({ ...prev, personalInfo: { ...prev.personalInfo, phone: e.target.value } }))}
                      className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                      placeholder="+1 (555) 123-4567"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-accent-hover hover:underline">Location</label>
                    <input
                      value={values.personalInfo.location}
                      onChange={(e) => setValues(prev => ({ ...prev, personalInfo: { ...prev.personalInfo, location: e.target.value } }))}
                      className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                      placeholder="City, State"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-accent-hover hover:underline">LinkedIn</label>
                    <input
                      type="url"
                      value={values.personalInfo.linkedin_url}
                      onChange={(e) => setValues(prev => ({ ...prev, personalInfo: { ...prev.personalInfo, linkedin_url: e.target.value } }))}
                      className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                      placeholder="https://linkedin.com/in/..."
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-accent-hover hover:underline">GitHub</label>
                    <input
                      type="url"
                      value={values.personalInfo.github_url}
                      onChange={(e) => setValues(prev => ({ ...prev, personalInfo: { ...prev.personalInfo, github_url: e.target.value } }))}
                      className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                      placeholder="https://github.com/..."
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm text-accent-hover hover:underline">Portfolio</label>
                  <input
                    type="url"
                    value={values.personalInfo.portfolio_url}
                    onChange={(e) => setValues(prev => ({ ...prev, personalInfo: { ...prev.personalInfo, portfolio_url: e.target.value } }))}
                    className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                    placeholder="https://yourportfolio.com"
                  />
                </div>
              </div>

              {/* Professional Summary Section */}
              <div className="glass-card p-6 mb-6">
                <h3 className="text-sm font-medium text-ink-muted mb-3">Professional Summary</h3>
                <p className="text-sm text-muted mb-2">(Optional - use Phase 18 rewritten content)</p>
                <textarea
                  value={values.summary}
                  onChange={(e) => setValues(prev => ({ ...prev, summary: e.target.value }))}
                  rows={4}
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm resize-none focus:ring-2 focus:ring-accent focus:border-accent"
                  placeholder="Write a compelling professional summary..."
                ></textarea>
              </div>

              {acceptedRewriteNotes.length > 0 && (
                <div className="glass-card p-6 mb-6">
                  <h3 className="text-sm font-medium text-ink-muted mb-2">Accepted rewrite suggestions (from saved version)</h3>
                  <p className="text-xs text-muted mb-3">Apply only updates local editor fields. You must save a new version to persist changes. No existing version is overwritten.</p>
                  <div className="space-y-3">
                    {acceptedRewriteNotes.map((n, idx) => {
                      const applied = Boolean(appliedRewriteKeys[n.key]);
                      const needsTarget = n.key === 'work_experience' || n.key === 'project_descriptions' || n.key === 'certifications_education';
                      const canApply = n.key === 'professional_summary' || needsTarget;
                      const targetOptions = n.key === 'work_experience'
                        ? values.experiences.map((e, i) => ({ value: String(i), label: `Experience #${i + 1}${e.job_title ? ` — ${e.job_title}` : ''}` }))
                        : n.key === 'project_descriptions'
                          ? values.projects.map((p, i) => ({ value: String(i), label: `Project #${i + 1}${p.name ? ` — ${p.name}` : ''}` }))
                          : n.key === 'certifications_education'
                            ? values.educations.map((e, i) => ({ value: String(i), label: `Education #${i + 1}${e.institution || e.degree ? ` — ${[e.degree, e.institution].filter(Boolean).join(' @ ')}` : ''}` }))
                            : [];
                      return (
                        <div key={`${n.key}-${idx}`} className="rounded-lg border border-border/50 p-3">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <p className="text-xs font-medium text-ink">{n.section}</p>
                            <span className="text-[11px] text-muted">{applied ? 'Applied locally' : canApply ? 'Can apply' : 'Manual review only'}</span>
                          </div>
                          <p className="text-sm text-muted whitespace-pre-wrap">{n.content}</p>
                          {needsTarget && (
                            <div className="mt-2">
                              <label className="block text-xs text-muted mb-1">Apply to existing entry</label>
                              <select
                                className="mtg-select"
                                value={rewriteApplyTarget[n.key] ?? ''}
                                onChange={(e) => setRewriteApplyTarget((prev) => ({ ...prev, [n.key]: e.target.value }))}
                                aria-label={`Apply target for ${n.section}`}
                              >
                                <option value="">Select an existing entry</option>
                                {targetOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                              </select>
                              {targetOptions.length === 0 && <p className="text-xs text-muted mt-1">No existing entries available. Add one first, then apply safely.</p>}
                            </div>
                          )}
                          <div className="mt-2 flex gap-2">
                            <Button type="button" variant="secondary" size="sm" onClick={() => applyAcceptedRewrite(n)} disabled={!canApply}>
                              {canApply ? 'Apply to editor' : 'Manual review only'}
                            </Button>
                            {applied && <span className="text-xs text-green-700 self-center">Applied (unsaved until you save a version)</span>}
                          </div>
                          {!canApply && <p className="text-xs text-muted mt-1">Structured auto-apply is not safe for this section. Use the text as a manual reference.</p>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Work Experience Section */}
              <div className="glass-card p-6 mb-6">
                <h3 className="text-sm font-medium text-ink-muted mb-3">Work Experience</h3>
                <p className="text-xs text-muted mb-2">Add, edit, or remove experience entries.</p>

                {/* Add new experience */}
                <div className="mb-4">
                  <button
                    type="button"
                    onClick={() => {
                      setValues(prev => ({
                        ...prev,
                        experiences: [...prev.experiences, {
                          job_title: '',
                          company: '',
                          start_date: '',
                          end_date: '',
                          current: false,
                          description: '',
                        }],
                      }));
                    }}
                    className="w-full text-sm text-accent-hover hover:underline mb-2">
                    + Add Experience Entry
                  </button>
                </div>

                {/* Experience entries */}
                {values.experiences.map((_exp, idx) => (
                  <div key={idx} className="pt-4 border-t border-border/50">
                    <div className="grid grid-cols-2 gap-4 mb-3">
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Job Title</label>
                        <input
                          value={values.experiences[idx].job_title}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, experiences: prev.experiences.map((item, i) => i === idx ? { ...item, job_title: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                          placeholder="Job title"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Company</label>
                        <input
                          value={values.experiences[idx].company}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, experiences: prev.experiences.map((item, i) => i === idx ? { ...item, company: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                          placeholder="Company"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 mb-3">
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Start Date</label>
                        <input
                          type="date"
                          value={values.experiences[idx].start_date}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, experiences: prev.experiences.map((item, i) => i === idx ? { ...item, start_date: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">End Date</label>
                        <input
                          type="date"
                          value={values.experiences[idx].end_date ?? ''}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, experiences: prev.experiences.map((item, i) => i === idx ? { ...item, end_date: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-accent-hover hover:underline">Description</label>
                      <textarea
                        rows={2}
                        value={values.experiences[idx].description}
                        onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, experiences: prev.experiences.map((item, i) => i === idx ? { ...item, description: v } : item) })); }}
                        className="w-full rounded-lg border border-border px-2 py-1 text-sm resize-none focus:ring-2 focus:ring-accent focus:border-accent"
                        placeholder="Key responsibilities and achievements..."
                      ></textarea>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setValues(prev => ({
                          ...prev,
                          experiences: prev.experiences.filter((_, i) => i !== idx),
                        }));
                      }}
                      className="mt-2 text-xs text-error hover:underline">
                        Remove
                      </button>
                  </div>
                ))}

                {values.experiences.length === 0 && (
                  <p className="text-xs text-muted mb-4">No experience entries added yet.</p>
                )}
              </div>

              {/* Education Section */}
              <div className="glass-card p-6 mb-6">
                <h3 className="text-sm font-medium text-ink-muted mb-3">Education</h3>
                <p className="text-xs text-muted mb-2">Add education entries.</p>

                {/* Add new education */}
                <div className="mb-4">
                  <button
                    type="button"
                    onClick={() => {
                      setValues(prev => ({
                        ...prev,
                        educations: [...prev.educations, {
                          institution: '',
                          degree: '',
                          field_of_study: '',
                          start_date: '',
                          end_date: '',
                          description: '',
                        }],
                      }));
                    }}
                    className="w-full text-sm text-accent-hover hover:underline mb-2">
                    + Add Education Entry
                  </button>
                </div>

                {values.educations.map((_edu, idx) => (
                  <div key={idx} className="pt-4 border-t border-border/50">
                    <div className="grid grid-cols-2 gap-4 mb-3">
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Institution</label>
                        <input
                          value={values.educations[idx].institution}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, educations: prev.educations.map((item, i) => i === idx ? { ...item, institution: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                          placeholder="University name"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Degree</label>
                        <input
                          value={values.educations[idx].degree}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, educations: prev.educations.map((item, i) => i === idx ? { ...item, degree: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                          placeholder="e.g., BS in Computer Science"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 mb-3">
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Field of Study</label>
                        <input
                          value={values.educations[idx].field_of_study}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, educations: prev.educations.map((item, i) => i === idx ? { ...item, field_of_study: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                          placeholder="Major or specialization"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Dates</label>
                        <input
                          type="date"
                          value={values.educations[idx].start_date}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, educations: prev.educations.map((item, i) => i === idx ? { ...item, start_date: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                        />
                        <input
                          type="date"
                          value={values.educations[idx].end_date ?? ''}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, educations: prev.educations.map((item, i) => i === idx ? { ...item, end_date: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-accent-hover hover:underline">Description</label>
                      <textarea
                        rows={2}
                        value={values.educations[idx].description}
                        onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, educations: prev.educations.map((item, i) => i === idx ? { ...item, description: v } : item) })); }}
                        className="w-full rounded-lg border border-border px-2 py-1 text-sm resize-none focus:ring-2 focus:ring-accent focus:border-accent"
                        placeholder="Honors, awards, or relevant coursework..."
                      ></textarea>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setValues(prev => ({
                          ...prev,
                          educations: prev.educations.filter((_, i) => i !== idx),
                        }));
                      }}
                      className="mt-2 text-xs text-error hover:underline">
                        Remove
                      </button>
                  </div>
                ))}

                {values.educations.length === 0 && (
                  <p className="text-xs text-muted mb-4">No education entries added yet.</p>
                )}
              </div>

              {/* Projects Section */}
              <div className="glass-card p-6 mb-6">
                <h3 className="text-sm font-medium text-ink-muted mb-3">Projects</h3>
                <p className="text-xs text-muted mb-2">Add project entries.</p>

                {/* Add new project */}
                <div className="mb-4">
                  <button
                    type="button"
                    onClick={() => {
                      setValues(prev => ({
                        ...prev,
                        projects: [...prev.projects, {
                          name: '',
                          description: '',
                          technologies: '',
                          project_url: '',
                          github_url: '',
                        }],
                      }));
                    }}
                    className="w-full text-sm text-accent-hover hover:underline mb-2">
                    + Add Project Entry
                  </button>
                </div>

                {values.projects.map((_proj, idx) => (
                  <div key={idx} className="pt-4 border-t border-border/50">
                    <div className="grid grid-cols-2 gap-4 mb-3">
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Project Name</label>
                        <input
                          value={values.projects[idx].name}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, projects: prev.projects.map((item, i) => i === idx ? { ...item, name: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                          placeholder="Project name"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Technologies</label>
                        <input
                          value={values.projects[idx].technologies}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, projects: prev.projects.map((item, i) => i === idx ? { ...item, technologies: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                          placeholder="e.g., React, Node.js, PostgreSQL"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 mb-3">
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Project URL</label>
                        <input
                          type="url"
                          value={values.projects[idx].project_url}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, projects: prev.projects.map((item, i) => i === idx ? { ...item, project_url: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                          placeholder="https://yourproject.com"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">GitHub URL</label>
                        <input
                          type="url"
                          value={values.projects[idx].github_url}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, projects: prev.projects.map((item, i) => i === idx ? { ...item, github_url: v } : item) })); }}
                          className="w-full rounded-lg border border-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                          placeholder="https://github.com/yourname/project"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-accent-hover hover:underline">Description</label>
                      <textarea
                        rows={2}
                        value={values.projects[idx].description}
                        onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, projects: prev.projects.map((item, i) => i === idx ? { ...item, description: v } : item) })); }}
                        className="w-full rounded-lg border border-border px-2 py-1 text-sm resize-none focus:ring-2 focus:ring-accent focus:border-accent"
                        placeholder="Describe the project and your role..."
                      ></textarea>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
        setValues(prev => ({
          ...prev,
          projects: prev.projects.filter((_, i) => i !== idx),
        }));
      }}
                      className="mt-2 text-xs text-error hover:underline">
                        Remove
                      </button>
                  </div>
                ))}

                {values.projects.length === 0 && (
                  <p className="text-xs text-muted mb-4">No projects added yet.</p>
                )}
              </div>

              {/* Skills Section */}
              <div className="glass-card p-6 mb-6">
                <h3 className="text-sm font-medium text-ink-muted mb-3">Skills</h3>
                <p className="text-xs text-muted mb-2">Add technical and other skills.</p>

                {/* Add new skill */}
                <div className="mb-4">
                  <button
                    type="button"
                    onClick={() => {
                      setValues(prev => ({
                        ...prev,
                        skills: [...prev.skills, {
                          name: '',
                          category: 'technical',
                        }],
                      }));
                    }}
                    className="w-full text-sm text-accent-hover hover:underline mb-2">
                    + Add Skill
                  </button>
                </div>

                {values.skills.map((_skill, idx) => (
                  <div key={idx} className="pt-3 border-b border-border/50">
                    <div className="grid grid-cols-3 gap-2 mb-2">
                      <div>
                        <label className="block text-xs text-accent-hover hover:underline">Skill Name</label>
                        <input
                          value={values.skills[idx].name}
                          onChange={(e) => { const v = e.target.value; setValues(prev => ({ ...prev, skills: prev.skills.map((item, i) => i === idx ? { ...item, name: v } : item) })); }}
                          className="w-full rounded-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                          placeholder="e.g., JavaScript"
                        />
                      </div>
                      <div>
                        <select
                          value={values.skills[idx].category}
                          onChange={(e) => { const v = e.target.value as 'technical' | 'other'; setValues(prev => ({ ...prev, skills: prev.skills.map((item, i) => i === idx ? { ...item, category: v } : item) })); }}
                          className="w-full rounded-border px-2 py-1 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                        >
                          <option value="technical">Technical</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setValues(prev => ({
                            ...prev,
                            skills: prev.skills.filter((_, i) => i !== idx),
                          }));
                        }}
                        className="self-center text-xs text-error">
                          Remove
                        </button>
                    </div>
                  </div>
                ))}

                {values.skills.length === 0 && (
                  <p className="text-xs text-muted mb-4">No skills added yet.</p>
                )}
              </div>

              {/* Form actions */}
              <div className="flex gap-3 pt-6">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="flex-1"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Saving…' : 'Save Resume Version'}
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => setShowEditor(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* ============= C. PREVIEW ============= */}
        {showPreview && selectedResume && (
          <Card className="glass-card mb-6">
            <h2 className="text-xl font-semibold text-ink mb-3">Resume Preview</h2>

            <div className="grid md:grid-cols-2 gap-6">
              {/* Left: Editor controls */}
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-accent-hover hover:underline">Template</label>
                  <select
                    value={selectedTemplate}
                    onChange={(e) => switchTemplate(e.target.value as 'professional' | 'modern' | 'minimal')}
                    className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:ring-2 focus:ring-accent focus:border-accent"
                  >
                    <option value="professional">Professional</option>
                    <option value="modern">Modern</option>
                    <option value="minimal">Minimal</option>
                  </select>
                </div>

                <div>
                  <label className="text-sm text-accent-hover hover:underline">Version</label>
                  <p className="text-muted small">
                    Version {nextVersionNumber(versions)} of {versions.length || 1}
                  </p>
                </div>

                <div>
                  <button
                    onClick={exportPdf}
                    disabled={!selectedResume}
                    className="w-full text-sm text-accent-hover hover:underline mb-2 disabled:opacity-60">
                    Export as PDF
                  </button>
                  <button
                    onClick={exportDocx}
                    disabled={!selectedResume}
                    className="w-full text-sm text-accent-hover hover:underline mb-2 disabled:opacity-60">
                    Export as DOCX
                  </button>
                  {versionStorageUnavailable && (
                    <p className="text-xs text-muted mt-1">Exports may be unavailable until version storage migration is applied.</p>
                  )}
                </div>
              </div>

              {/* Right: Live Preview */}
              <div>
                <h3 className="text-sm font-medium text-ink mb-3">Preview</h3>
                {previewError && <p role="alert" className="text-sm text-error mb-2">{previewError}</p>}
                {/* Sandboxed iframe keeps backend HTML/CSS rendering while preventing
                    any embedded script or event handler from executing in the app origin. */}
                <iframe
                  title="Resume preview"
                  srcDoc={previewHtml}
                  sandbox=""
                  className="w-full border rounded-lg border-border/50 overflow-hidden h-[400px] md:h-[600px] bg-white"
                />
                <div className="mt-4 text-xs text-muted">
                  {previewCss ? 'Custom CSS applied' : 'Default template styles'}
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <Button
                variant="secondary"
                onClick={() => setShowPreview(false)}
              >
                Back to Editor
              </Button>
              <Button
                variant="primary"
                onClick={() => setShowVersionManagement(true)}
              >
                Save Version
              </Button>
            </div>
          </Card>
        )}

        {/* ============= D. VERSION MANAGEMENT ============= */}
        {showVersionManagement && selectedResume && (
          <Card className="glass-card mb-6">
            <h2 className="text-xl font-semibold text-ink mb-3">Version History</h2>
            {versionsError && <p role={versionStorageUnavailable ? 'status' : 'alert'} className="text-sm text-muted mb-3">{versionsError}</p>}

            {versions.length === 0 ? (
              <EmptyState
                title="No versions yet"
                description="Save your first resume version above."
              >
              </EmptyState>
            ) : (
              <div className="max-h-96 overflow-y-auto space-y-2">
                {versions.map((version) => {
                  const isActive = activeVersionId === version.id;
                  return (
                  <div
                    key={version.id}
                    className={`p-3 rounded-lg border transition-colors cursor-pointer ${isActive ? 'border-accent bg-surface-secondary' : 'border-border hover:bg-surface-secondary'}`}
                    onClick={() => { void loadVersionIntoEditor(version.id); }}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void loadVersionIntoEditor(version.id); } }}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isActive}
                    aria-label={`Load version ${version.name}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg border-border flex items-center justify-center">
                        <strong>{version.version_number ?? version.version}</strong>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-ink truncate line-clamp-1">
                          {version.name}
                          {isActive ? <span className="ml-2 text-xs text-accent">(Active)</span> : null}
                        </p>
                        <p className="text-xs text-muted line-clamp-1">
                          {version.template || 'professional'} template ? {new Date(version.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      {isLoadingVersion && isActive ? <span className="text-xs text-muted">Loading...</span> : null}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}

            <div className="mt-4 flex gap-2">
              <Button variant="secondary" onClick={() => setShowVersionManagement(false)}>
                Close
              </Button>
              {editingVersion ? (
                <Button variant="secondary" onClick={() => setEditingVersion(null)}>
                  Cancel
                </Button>
              ) : (
                <Button variant="primary" onClick={() => setEditingVersion({ id: null, version: versions.length + 1 })}>
                  Create New Version
                </Button>
              )}
            </div>
          </Card>
        )}

        {/* ============= Reduced-motion indicator ============= */}
        {showPreview && (
          <p className="mt-4 text-sm text-muted">
            Reduced motion mode is active. Animations have been minimized.
          </p>
        )}
      </main>
    </div>
  );
};
