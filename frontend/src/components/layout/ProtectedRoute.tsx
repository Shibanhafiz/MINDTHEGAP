import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { Loading } from '../ui/Loading';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';

export const ProtectedRoute = ({ children }: { children?: ReactNode }) => {
  const { status, error, refresh } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <Loading fullPage>Checking your session…</Loading>;
  }

  if (status === 'error') {
    return (
      <div className="max-w-md mx-auto mt-12">
        <Card>
          <h2 className="text-lg font-bold text-slate-900 mb-2">Unable to verify session</h2>
          <p className="text-sm text-slate-600 mb-4">
            {error ?? 'The server could not be reached.'}
          </p>
          <Button variant="secondary" onClick={() => void refresh()}>
            Try again
          </Button>
        </Card>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

export const AuthRoute = ({ children }: { children?: ReactNode }) => {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <Loading fullPage>Checking your session…</Loading>;
  }

  if (status === 'authenticated') {
    const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
    const destination = from && from !== location.pathname ? from : '/dashboard';
    return <Navigate to={destination} replace />;
  }

  return <>{children}</>;
};


export const AdminRoute = ({ children }: { children?: ReactNode }) => {
  const { status, error, refresh, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <Loading fullPage>Checking your session...</Loading>;
  }
  if (status === 'error') {
    return (
      <div className="max-w-md mx-auto mt-12">
        <Card>
          <h2 className="text-lg font-bold text-slate-900 mb-2">Unable to verify session</h2>
          <p className="text-sm text-slate-600 mb-4">{error ?? 'The server could not be reached.'}</p>
          <Button variant="secondary" onClick={() => void refresh()}>Try again</Button>
        </Card>
      </div>
    );
  }
  if (status === 'unauthenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (user?.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto mt-12">
        <Card>
          <h2 className="text-lg font-bold text-slate-900 mb-2">Access denied</h2>
          <p className="text-sm text-slate-600">This area is available to administrators only.</p>
        </Card>
      </div>
    );
  }
  return children ? <>{children}</> : <Outlet />;
};
