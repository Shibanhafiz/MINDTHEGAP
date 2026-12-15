import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { useAuth } from '../hooks/useAuth';
import { fullNameError, isEmail, passwordError } from '../lib/validation';

export const Register = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const nextErrors: Record<string, string> = {};
    const nameError = fullNameError(fullName);
    if (nameError) nextErrors.fullName = nameError;
    if (!email.trim()) nextErrors.email = 'Email is required.';
    else if (!isEmail(email)) nextErrors.email = 'Enter a valid email address.';
    const pwError = passwordError(password);
    if (pwError) nextErrors.password = pwError;
    if (!confirmPassword) nextErrors.confirmPassword = 'Please confirm your password.';
    else if (password !== confirmPassword) nextErrors.confirmPassword = 'Passwords do not match.';
    setErrors(nextErrors);
    setError('');

    if (Object.keys(nextErrors).length > 0) {
      // Move focus to the first invalid field so the error is announced and editable.
      requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }

    setSubmitting(true);
    try {
      const result = await register({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
      });
      if (result.ok) {
        navigate('/login', {
          replace: true,
          state: { message: 'Account created. Please sign in.' },
        });
      } else {
        setError(result.error ?? 'Unable to create account. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen">
      <a id="skip-link" href="#main-content">
        Skip to main content
      </a>
      <main id="main-content" tabIndex={-1} className="w-full max-w-md mx-auto">
    <Card className="w-full">
      <h1 className="text-xl font-semibold mb-6">Create account</h1>
      <form ref={formRef} onSubmit={handleSubmit} noValidate>
        <Input
          label="Full name"
          name="full_name"
          type="text"
          autoComplete="name"
          maxLength={100}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={errors.fullName}
          required
        />
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          required
        />
        <Input
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          required
        />
        <Input
          label="Confirm password"
          name="confirm_password"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={errors.confirmPassword}
          required
        />
        {error && (
          <p role="alert" className="text-xs text-error mb-4">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={submitting} className="w-full">
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <p className="mt-6 text-sm text-center text-muted">
        Already have an account?{' '}
        <Link to="/login" className="text-accent underline underline-offset-2 hover:text-accent-hover">
          Sign in
        </Link>
      </p>
    </Card>
      </main>
    </div>
  );
};
