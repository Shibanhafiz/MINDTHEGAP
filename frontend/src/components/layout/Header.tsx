import { Link } from 'react-router-dom';
import { Button } from '../ui/Button';
import { useAuth } from '../../hooks/useAuth';

const LogoMark = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const Header = () => {
  const { status, user, logout } = useAuth();

  return (
    <header className="glass-floating mx-4 mt-3 rounded-xl sticky top-3 z-40">
      <div className="flex items-center justify-between px-6 py-3.5">
        <Link to="/" className="flex items-center gap-2 text-xl font-semibold text-ink tracking-tight">
          <LogoMark />
          <span>Mind the Gap AI</span>
        </Link>
        <div className="flex items-center gap-3">
          {status === 'authenticated' ? (
            <>
              <Link
                to="/profile"
                aria-label={user?.email ? `Your profile (${user.email})` : 'Your profile'}
                className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-surface-secondary transition-colors"
              >
                <span className="w-7 h-7 rounded-full bg-accent-light text-accent-hover flex items-center justify-center text-xs font-semibold">
                  {(user?.full_name || user?.email || 'U').charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline text-xs font-medium text-ink-muted">
                  {user?.email}
                </span>
              </Link>
              <Button variant="ghost" size="sm" className="glass-button" onClick={() => void logout()}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/register"
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-secondary transition-colors"
              >
                Get started
              </Link>
              <Button asChild size="sm">
                <Link to="/login">Sign in</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
