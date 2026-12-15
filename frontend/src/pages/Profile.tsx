import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Textarea } from '../components/ui/Input';
import { Loading } from '../components/ui/Loading';
import { PageHeader } from '../components/ui/PageHeader';
import { ApiError, api } from '../lib/api';

interface ProfileData {
  id: string;
  role: string;
  full_name: string;
  email: string;
  institution: string | null;
  department: string | null;
  education_level: string | null;
  current_academic_year: string | null;
  graduation_year: number | null;
  bio: string | null;
  location: string | null;
  career_interests: string | null;
}

type FormValues = {
  institution: string;
  department: string;
  education_level: string;
  current_academic_year: string;
  graduation_year: string;
  bio: string;
  location: string;
  career_interests: string;
};

const emptyForm: FormValues = {
  institution: '',
  department: '',
  education_level: '',
  current_academic_year: '',
  graduation_year: '',
  bio: '',
  location: '',
  career_interests: '',
};

function toForm(profile: ProfileData): FormValues {
  return {
    institution: profile.institution ?? '',
    department: profile.department ?? '',
    education_level: profile.education_level ?? '',
    current_academic_year: profile.current_academic_year ?? '',
    graduation_year:
      profile.graduation_year === null ? '' : String(profile.graduation_year),
    bio: profile.bio ?? '',
    location: profile.location ?? '',
    career_interests: profile.career_interests ?? '',
  };
}

export const Profile = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [form, setForm] = useState<FormValues>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [yearError, setYearError] = useState('');
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let active = true;
    api
      .get<ProfileData>('/api/v1/profiles/me')
      .then((data) => {
        if (!active) return;
        setProfile(data);
        setForm(toForm(data));
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError ? err.message : 'Unable to load your profile.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const update = (field: keyof FormValues, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setSuccess('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setYearError('');

    const year = form.graduation_year.trim();
    if (year && !/^\d{4}$/.test(year)) {
      setYearError('Graduation year must be a four-digit number.');
      requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLElement>('[name="graduation_year"]')?.focus();
      });
      return;
    }
    if (year && (Number(year) < 1900 || Number(year) > 2100)) {
      setYearError('Graduation year must be between 1900 and 2100.');
      requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLElement>('[name="graduation_year"]')?.focus();
      });
      return;
    }

    setSaving(true);
    try {
      const updated = await api.patch<ProfileData>('/api/v1/profiles/me', {
        ...form,
        graduation_year: year ? Number(year) : null,
      });
      setProfile(updated);
      setForm(toForm(updated));
      setSuccess('Profile saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save your profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Loading>Loading profile…</Loading>;
  }

  return (
    <div>
      <PageHeader
        eyebrow="Profile"
        title="Profile"
        description="Manage your account details, academic background, and career interests."
      />
      <Card className="max-w-2xl glass-lavender" material="glass">
        <div className="flex items-center gap-4 mb-6 pb-6 border-b border-border">
          <div className="w-12 h-12 rounded-full bg-accent-light flex items-center justify-center text-accent-hover font-semibold">
            {(profile?.full_name || user?.email || 'U').charAt(0).toUpperCase()}
          </div>
          <div>
            <h2 className="font-semibold text-ink">
              {profile?.full_name || user?.full_name || user?.email || 'User'}
            </h2>
            <p className="text-sm text-muted">{profile?.email || user?.email || ''}</p>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-error bg-error-light border border-error/20 rounded-lg p-3 mb-4">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="text-sm text-success bg-success-light border border-success/20 rounded-lg p-3 mb-4">
            {success}
          </p>
        )}

        <form ref={formRef} onSubmit={handleSubmit} noValidate>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
            <Input label="College / institution" name="institution" value={form.institution} onChange={(e) => update('institution', e.target.value)} />
            <Input label="Degree / program" name="education_level" value={form.education_level} onChange={(e) => update('education_level', e.target.value)} />
            <Input label="Branch / specialization" name="department" value={form.department} onChange={(e) => update('department', e.target.value)} />
            <Input label="Current academic year" name="current_academic_year" value={form.current_academic_year} onChange={(e) => update('current_academic_year', e.target.value)} />
            <Input
              label="Graduation year"
              name="graduation_year"
              value={form.graduation_year}
              onChange={(e) => {
                update('graduation_year', e.target.value);
                setYearError('');
              }}
              error={yearError || undefined}
              inputMode="numeric"
            />
            <Input label="Location" name="location" value={form.location} onChange={(e) => update('location', e.target.value)} />
          </div>
          <Input label="Career interests" name="career_interests" value={form.career_interests} onChange={(e) => update('career_interests', e.target.value)} placeholder="e.g. backend development, data analysis" />
          <Textarea label="Short professional introduction" name="bio" value={form.bio} onChange={(e) => update('bio', e.target.value)} placeholder="Tell us about your goals" rows={4} />
          <Button type="submit" variant="primary" disabled={saving} className="w-full mt-2">
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </form>
      </Card>
    </div>
  );
};
