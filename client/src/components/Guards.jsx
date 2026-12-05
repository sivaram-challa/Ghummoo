import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Spinner } from './ui';

export function RequireRole({ roles, children }) {
  const { user, loading, signedOutEverywhere } = useAuth();
  const location = useLocation();
  if (loading) return <div className="pt-32"><Spinner /></div>;
  if (!user) {
    // "Sign out everywhere" clears the user while this guard is mounted, so carry the reason in
    // the redirect itself; the sign-in page explains it once and then forgets the flag.
    const flag = signedOutEverywhere ? '&signedOut=1' : '';
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}${flag}`} replace />;
  }
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}
