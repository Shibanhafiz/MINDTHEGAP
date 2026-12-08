import { Link } from 'react-router-dom';
import { Button } from '../ui/Button';
import { useAuth } from '../../hooks/useAuth';

export const Header = () => {
  const { status, user, logout } = useAuth();

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="flex items-center justify-between px-6 py-4">
        <Link to="/" className="text-xl font-bold text-slate-900 tracking-tight">
          Mind the Gap AI
        </Link>
        <div className="flex items-center gap-3">
          {status === 'authenticated' ? (
            <>
              <span className="hidden sm:inline text-sm text-slate-600">{user?.email}</span>
              <Button variant="ghost" onClick={() => void logout()}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/register"
                className="rounded-md px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-indigo-600 transition-colors"
              >
                Get started
              </Link>
              <Button asChild variant="primary">
                <Link to="/login">Sign in</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
