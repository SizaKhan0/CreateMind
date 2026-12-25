import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Spinner } from '../ui/Primitives';

/** Blocks unauthenticated access; preserves the intended destination. */
export function ProtectedRoute() {
  const { session, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg">
        <Spinner label="Loading…" />
      </div>
    );
  }
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

/**
 * Blocks non-administrators. The server/database enforces this too (RLS +
 * security-definer admin functions) — this guard only avoids rendering UI the
 * user cannot use.
 */
export function AdminRoute() {
  const { isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg">
        <Spinner label="Loading…" />
      </div>
    );
  }
  if (!isAdmin) {
    return <Navigate to="/" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}

/** Redirects authenticated users away from auth pages. */
export function GuestRoute() {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg">
        <Spinner label="Loading…" />
      </div>
    );
  }
  if (session) return <Navigate to="/" replace />;
  return <Outlet />;
}
