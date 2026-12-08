import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { useAuth } from '../hooks/useAuth';
import { isEmail, passwordError } from '../lib/validation';

export const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const notice = (location.state as { message?: string } | null)?.message;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim()) nextErrors.email = 'Email is required.';
    else if (!isEmail(email)) nextErrors.email = 'Enter a valid email address.';
    const pwError = passwordError(password);
    if (pwError) nextErrors.password = pwError;
    setErrors(nextErrors);
    setError('');

    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const result = await login({ email: email.trim(), password });
      if (result.ok) {
        const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
        navigate(from && from !== '/login' ? from : '/dashboard', { replace: true });
      } else {
        setError(result.error ?? 'Unable to sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <h2 className="text-xl font-bold mb-6">Sign in</h2>
      {notice && (
        <p role="status" className="text-sm text-green-700 bg-green-50 border border-green-100 rounded-md p-3 mb-4">
          {notice}
        </p>
      )}
      <form onSubmit={handleSubmit} noValidate>
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          required
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          required
        />
        {error && (
          <p role="alert" className="text-xs text-red-600 mb-4">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={submitting} className="w-full">
          {submitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <p className="mt-6 text-sm text-center text-slate-600">
        Don't have an account?{' '}
        <Link to="/register" className="text-indigo-600 hover:underline">
          Create one
        </Link>
      </p>
    </Card>
  );
};
