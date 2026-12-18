import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { Loading } from "../components/ui/Loading";
import { Toggle } from "../components/ui/Toggle";
import { apiErrorMessage } from "../lib/format";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../components/ui/useToast";

interface ResumeStructuredData {
  full_name: string | null;
  email: string | null;
  phone: string | null;
  professional_summary: string | null;
  education: (string | null)[];
  skills: (string | null)[];
  projects: (string | null)[];
  work_experience: (string | null)[];
  certifications: (string | null)[];
  achievements: (string | null)[];
}

interface ResumeItem {
  id: string;
  original_filename: string;
  display_name: string;
  file_type: string;
  file_size: number;
  processing_status: string;
  created_at: string;
  updated_at: string;
}

const uploadSchema = yup.object({
  resume: yup.mixed()
    .test("file-type", "Unsupported file type", (value: any) => {
      if (!value) return true;
      const name = value.name || "";
      const ext = name.split(".").pop()?.toLowerCase();
      return ["pdf", "docx"].includes(ext);
    })
    .test("file-size", "File too large", (value: any) => {
      if (!value) return true;
      return value.size <= 5 * 1024 * 1024; // 5 MB
    }),
});

export const Resume = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [selectedResume, setSelectedResume] = useState<ResumeItem | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [structuredData, setStructuredData] = useState<ResumeStructuredData>({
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
  });
  const [showExtracted, setShowExtracted] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmiting },
    reset,
  } = useForm<{ resume: File }>({
    resolver: yupResolver(uploadSchema),
  });

  // Fetch resumes on mount
  useEffect(() => {
    if (!user) return;
    async function fetchResumes() {
      try {
        const response = await api.get<ResumeItem[]>("/api/v1/resumes");
        setResumes(response.data);
      } catch (err) {
        console.error("Failed to fetch resumes:", err);
      }
    }
    fetchResumes();
  }, [user]);

  // Update structured data when extracted text changes
  useEffect(() => {
    if (!selectedResume) return;
    // In a real implementation, we'd call an API to get the structured data
    // or compute it from the extracted text on the frontend
    setShowExtracted(true);
  }, [selectedResume]);

  const onUploadSubmit = async (data: { resume: File }) => {
    if (!user) return;
    setUploadProgress(0);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append("resume", data.resume);
      setUploadProgress(20);
      const response = await api.post<ResumeItem>("/api/v1/resumes", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
        onUploadProgress: (progress) => {
          setUploadProgress(Math.min(95, Math.round((progress.loaded / progress.total) * 100)));
        },
      });
      setResumes((prev) => {
        // Replace any existing resume with the new one
        return [response.data];
      });
      setShowUpload(false);
      setUploadProgress(100);
      setTimeout(() => reset(), 100);
      useToast({
        title: "Resume uploaded successfully",
        description: "Your resume is being processed.",
        status: "success",
        duration: 3000,
      });
    } catch (err: any) {
      setUploadError(err instanceof Error ? err.message : "Unknown error");
      useToast({
        title: "Upload failed",
        description: err.message || "Please try again.",
        status: "error",
        duration: 5000,
      });
    }
  };

  const onDeleteResume = async (resumeId: string) => {
    setShowDeleteConfirm(true);
    // We'll handle the actual deletion in the confirm handler
  };

  const confirmDeleteResume = async (resumeId: string) => {
    setShowDeleteConfirm(false);
    try {
      await api.delete(`/api/v1/resumes/${resumeId}`);
      setResumes((prev) => prev.filter((r) => r.id !== resumeId));
      setSelectedResume(null);
      setStructuredData({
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
      });
      setShowExtracted(false);
      useToast({
        title: "Resume deleted",
        description: "Your resume has been removed.",
        status: "success",
        duration: 3000,
      });
    } catch (err: any) {
      setShowDeleteConfirm(true);
      useToast({
        title: "Delete failed",
        description: err.message || "Please try again.",
        status: "error",
        duration: 5000,
      });
    }
  };

  const onRenameResume = async (resumeId: string, currentName: string) => {
    setEditName(currentName);
    // Model for rename is handled separately
  };

  const handleEditConfirm = async (resumeId: string) => {
    try {
      await api.patch(`/api/v1/resumes/${resumeId}`, {
        display_name: editName,
      });
      setResumes((prev) =>
        prev.map((r) => (r.id === resumeId ? { ...r, display_name: editName } : r))
      );
      setIsEditing(false);
      setEditName("");
      useToast({
        title: "Resume renamed",
        description: "Your resume display name has been updated.",
        status: "success",
        duration: 3000,
      });
    } catch (err: any) {
      useToast({
        title: "Rename failed",
        description: err.message || "Please try again.",
        status: "error",
        duration: 5000,
      });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50">
        <h1 className="text-2xl font-semibold text-ink">
          {"Resume"}{" "}{user?.full_name && `, ${user.full_name}`}
        </h1>
      </header>

      <div className="p-4 lg:p-6">
        {/* Upload section */}
        <Card className="mb-6 glass-card">
          <h2 className="text-xl font-semibold text-ink mb-3">
            Upload Resume
          </h2>
          <p className="text-sm text-muted mb-4">
            Accepted formats: PDF or DOCX. Maximum file size: 5 MB.
          </p>

          {/* Upload form */}
          {showUpload ? (
            <form
              onSubmit={handleSubmit(onUploadSubmit)}
              className="space-y-4"
              noValidate
            >
              <div>
                <label className="block text-sm font-medium text-ink-muted mb-2">
                  Drag & drop or browse files
                </label>
                <div className="border-2 border-border rounded-lg px-6 py-8 text-center cursor-pointer hover:bg-surface-secondary transition-colors">
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pdf, .docx"
                    name="resume"
                    {...register()}
                    className="hidden"
                  />
                  <p className="text-muted">Click or drag a PDF or DOCX file here</p>
                  <p className="text-xs font-medium mt-2 text-accent">
                    Max 5 MB · PDF · DOCX
                  </p>
                </div>
              </div>
              <div>
                <Button type="submit" disabled={isSubmiting}>
                  {isSubmiting ? "Uploading…" : "Upload Resume"}
                </Button>
                <p className="text-xs text-muted mt-2">
                  {uploadProgress > 0 ? `Uploading: ${uploadProgress}%` : ""}
                </p>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-end">
              <Button
                variant="outline"
                onClick={() => setShowUpload(true)}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-accent hover:bg-surface-secondary hover:text-ink"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M11 9H5a2 2 0 012-2h6a2 2 0 012 2h-6M11 5a2 2 0 012-2h2a2 2 0 012 2v-2z"
                  />
                </svg>
                Upload Resume
              </Button>
            </div>
          )}

          {/* Error state */}
          {uploadError && (
            <p role="alert" className="mt-2 text-sm text-error">{uploadError}</p>
          )}
        </Card>

        {/* Resume list section */}
        <Card className="mb-6 glass-card">
          <h2 className="text-xl font-semibold text-ink mb-3">
            Your Resumes
          </h2>
          {resumes.length === 0 ? (
            <EmptyState
              title="No resumes yet"
              description="Upload your first resume to get started."
            />
          ) : (
            <div className="space-y-3">
              {resumes.map((resume) => (
                <div key={resume.id} className="flex items-center gap-3">
                  <Card className="glass-card flex-1 min-w-0">
                    <div className="p-3">
                      <p className="font-medium text-ink truncate">
                        {resume.display_name}
                      </p>
                      <p className="text-xs text-muted">
                        {resume.file_type.toUpperCase()} · {resume.file_size} KB
                      </p>
                      <p className="text-xs text-muted">
                        {resume.processing_status}
                      </p>
                    </div>
                  </Card>
                  <div className="flex gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedResume(resume)}
                      disabled={isEditing}
                    >
                      View
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      variant="secondary"
                      onClick={() => setShowDeleteConfirm(true)}
                    >
                      Delete
                    </Button>
                    {selectedResume?.id === resume.id && (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setEditName(resume.display_name)}
                        >
                          Rename
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          variant="secondary"
                          onClick={() => onRenameResume(resume.id, resume.display_name)}
                        >
                          Save
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Resume details section (shown when a resume is selected) */}
        {selectedResume && (
          <Card className="glass-card">
            <h2 className="text-xl font-semibold text-ink mb-3">
              {selectedResume.display_name}
            </h2>
            <p className="text-sm text-muted mb-2">
              {selectedResume.file_type.toUppercase()} · {selectedResume.file_size} KB
            </p>
            <p className="text-sm text-muted mb-4">
              Submitted: {new Date(selectedResume.created_at).toLocaleDateString()}
            </p>

            {/* Extracted text */}
            {showExtracted && structuredData.full_name !== null ? (
              <div className="mb-4">
                <h3 className="font-medium text-ink mb-2">Extracted Text</h3>
                <p className="text-sm text-muted leading-relaxed">
                  {structuredData.professional_summary || "No text extracted"}
                </p>
              </div>
            ) : (
              <div className="mb-4">
                <h3 className="font-medium text-ink mb-2">Extracted Text</h3>
                <p className="text-sm text-muted">
                  No text extracted yet. The resume is being processed.
                </p>
              </div>
            )}

            {/* Structured information */}
            {showExtracted && structuredData.full_name !== null ? (
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <p className="text-xs text-muted mb-1">Full Name</p>
                  <p className="font-medium text-ink">{structuredData.full_name || "Not identified"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Email</p>
                  <p className="font-medium text-ink">{structuredData.email || "Not identified"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Phone</p>
                  <p className="font-medium text-ink">{structuredData.phone || "Not identified"}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted mb-1">Education</p>
                  <p className="text-sm text-ink-muted">
                    {structuredData.education?.length
                      ? structuredData.education.join(", ")
                      : "Not identified"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Skills</p>
                  <p className="text-sm text-ink-muted">
                    {structuredData.skills?.length
                      ? structuredData.skills.join(", ")
                      : "Not identified"}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs text-muted mb-1">Work Experience</p>
                <p className="text-sm text-ink-muted">
                  {structuredData.work_experience?.length
                    ? structuredData.work_experience.join(". ")
                    : "Not identified"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted mb-1">Certifications</p>
                  <p className="text-sm text-ink-muted">
                    {structuredData.certifications?.length
                      ? structuredData.certifications.join(", ")
                      : "Not identified"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Achievements</p>
                  <p className="text-sm text-ink-muted">
                    {structuredData.achievements?.length
                      ? structuredData.achievements.join(". ")
                      : "Not identified"}
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-sm text-muted">
                  Structured information will appear here once the resume is processed.
                </p>
              </div>
            )}

            {/* Action buttons */}
            <div className="flex gap-2 mt-4">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedResume(null)}
              >
                Close
              </Button>
              {selectedResume?.processing_status !== "completed" && (
                <Button
                  disabled={true}
                  size="sm"
                >
                  Processing…
                </Button>
              )}
            </div>
          </Card>
        )}

        {/* Delete confirmation */}
        {showDeleteConfirm && (
          <Card className="glass-card glass-card-bordered">
            <h3 className="font-medium text-ink mb-3">Delete Resume</h3>
            <p className="text-sm text-muted mb-4">
              Are you sure you want to delete <strong>{selectedResume?.display_name || ""}</strong>? This action cannot be undone.
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={() => confirmDeleteResume(selectedResume?.id || "")}
                className="flex-1"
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