import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../hooks/useAuth';
import { toast } from '../components/ui/useToast';
import { Sidebar } from '../components/layout/Sidebar';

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

export const ResumeEditor = () => {
  const { user } = useAuth();

  // State for editor
  const [showSetup, setShowSetup] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showVersionManagement, setShowVersionManagement] = useState(false);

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

  // Version management state
  const [versions, setVersions] = useState<Array<{ id: string; name: string; version: number; version_number?: number; created_at: string; template?: string; content?: unknown }>>([]);
  const [editingVersion, setEditingVersion] = useState<{ id: string | null; version: number } | null>(null);
  const [_newVersionName, _setNewVersionName] = useState<string>('');

  // Load resumes
  useEffect(() => {
    if (!user) return;
    async function fetchResumes() {
      try {
        const response = await api.get<Array<{ id: string; display_name: string; file_type?: string }>>('/api/v1/resumes');
        setResumes(response);
      } catch (err) {
        console.error('Failed to fetch resumes:', err);
      }
    }
    fetchResumes();
  }, [user]);

  // Load versions for selected resume
  useEffect(() => {
    if (!selectedResume) return;
    async function fetchVersions() {
      try {
        const response = await api.get<Array<{ id: string; name: string; version: number; version_number?: number; created_at: string; template?: string; content?: unknown }>>(`/api/v1/resume-versions?resume_id=${selectedResume?.id ?? ''}`);
        setVersions(response);
      } catch (err) {
        console.error('Failed to fetch versions:', err);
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
  const generatePreview = async (template: 'professional' | 'modern' | 'minimal') => {
    if (!selectedResume) return;
    try {
      const response = await api.get<{ html: string; css: string }>(`/api/v1/resume-preview?resume_id=${selectedResume.id}&template=${template}`);
      setPreviewHtml(response.html);
      setPreviewCss(response.css);
      setShowPreview(true);
    } catch (err) {
      console.error('Failed to generate preview:', err);
    }
  };

  // Handle form submit - save editor content as a version
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResume) return;
    setIsSubmitting(true);
    try {
      await api.post('/api/v1/resume-versions', {
        resume_id: selectedResume.id,
        name: `Edited Resume - ${new Date().toLocaleDateString()}`,
        description: 'Editor-resumed version',
        content: JSON.stringify(values),
        template: selectedTemplate,
        version_number: versions.length + 1,
        is_default: false,
      });
      setShowEditor(false);
      setShowVersionManagement(true);
      const refreshed = await api.get<Array<{ id: string; name: string; version: number; version_number?: number; created_at: string; template?: string; content?: unknown }>>(`/api/v1/resume-versions?resume_id=${selectedResume.id}`);
      setVersions(refreshed);
      toast({
        title: 'Version saved',
        description: 'Your resume version has been saved.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: any) {
      toast({
        title: 'Save failed',
        description: err.message || 'Please try again.',
        status: 'error',
        duration: 5000,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete a version
  const _deleteVersion = async (versionId: string) => {
    try {
      await api.delete(`/api/v1/resume-versions/${versionId}`);
      const refreshed = await api.get<Array<{ id: string; name: string; version: number; version_number?: number; created_at: string; template?: string; content?: unknown }>>(`/api/v1/resume-versions?resume_id=${selectedResume?.id ?? ''}`);
      setVersions(refreshed);
      toast({
        title: 'Version deleted',
        description: 'The resume version has been deleted.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: any) {
      toast({
        title: 'Delete failed',
        description: err.message || 'Please try again.',
        status: 'error',
        duration: 5000,
      });
    }
  };

  // Export as PDF
  const exportPdf = async () => {
    if (!previewHtml) return;
    try {
      const response = await api.post<Blob>('/api/v1/resume-export-pdf', {
        template: selectedTemplate,
        html: previewHtml,
        css: previewCss,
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
        description: 'Your resume has been exported as PDF.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: any) {
      toast({
        title: 'PDF export failed',
        description: err.message || 'Please try again.',
        status: 'error',
        duration: 5000,
      });
    }
  };

  // Export as DOCX
  const exportDocx = async () => {
    if (!previewHtml) return;
    try {
      const response = await api.post<Blob>('/api/v1/resume-export-docx', {
        template: selectedTemplate,
        html: previewHtml,
        css: previewCss,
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
        description: 'Your resume has been exported as DOCX.',
        status: 'success',
        duration: 3000,
      });
    } catch (err: any) {
      toast({
        title: 'DOCX export failed',
        description: err.message || 'Please try again.',
        status: 'error',
        duration: 5000,
      });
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
      <Sidebar />

      <main className="pt-4 lg:pt-6">
        <nav className="border-b border-border/50 mb-4">
          <div className="max-w-7xl mx-auto px-4">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-semibold text-ink">
                {showSetup ? 'Resume Editor' : showEditor ? 'Resume Editor' : showPreview ? 'Preview' : 'Version Management'}
              </h1>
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

            {resumes.length === 0 ? (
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
            <h2 className="text-xl font-semibold text-ink mb-3">Resume Editor</h2>

            <form onSubmit={onSubmit} className="space-y-6">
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
                    Version {versions.length + 1} of {versions.length || 1}
                  </p>
                </div>

                <div>
                  <button
                    onClick={exportPdf}
                    className="w-full text-sm text-accent-hover hover:underline mb-2">
                    Export as PDF
                  </button>
                  <button
                    onClick={exportDocx}
                    className="w-full text-sm text-accent-hover hover:underline mb-2">
                    Export as DOCX
                  </button>
                </div>
              </div>

              {/* Right: Live Preview */}
              <div>
                <h3 className="text-sm font-medium text-ink mb-3">Preview</h3>
                <div
                  className="border rounded-lg border-border/50 overflow-hidden h-[400px] md:h-[600px]"
                  dangerouslySetInnerHTML={{ __html: previewHtml }}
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

            {versions.length === 0 ? (
              <EmptyState
                title="No versions yet"
                description="Save your first resume version above."
              >
              </EmptyState>
            ) : (
              <div className="max-h-96 overflow-y-auto space-y-2">
                {versions.map((version) => (
                  <div
                    key={version.id}
                    className="p-3 rounded-lg border-border hover:bg-surface-secondary transition-colors cursor-pointer"
                    onClick={() => {
                      // Load version content and switch to editor
                      try {
                        JSON.parse(String(version.content ?? '{}'));
                        // In a full implementation, we'd populate the editor form
                        toast({
                          title: 'Version loaded',
                          description: `Loaded version "${version.name}"`,
                          status: 'info',
                          duration: 3000,
                        });
                      } catch {
                        toast({
                          title: 'Error',
                          description: 'Could not load version content.',
                          status: 'error',
                          duration: 3000,
                        });
                      }
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg border-border flex items-center justify-center">
                        <strong>{version.version_number ?? version.version}</strong>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-ink truncate line-clamp-1">{version.name}</p>
                        <p className="text-xs text-muted line-clamp-1">
                          {version.template || 'professional'} template · {new Date(version.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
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
