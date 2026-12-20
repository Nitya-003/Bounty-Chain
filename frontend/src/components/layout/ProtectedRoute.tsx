import { ReactNode, useEffect } from 'react';
import { useAuth } from '../../context/authContext';
import { useToast } from '../../context/toastContext';
import { useRouter } from '../../router/routerContext';
import type { UserRole } from '../../types';

export function ProtectedRoute({
  children,
  requiredRole,
}: {
  children: ReactNode;
  requiredRole?: UserRole;
}) {
  const { user, isAuthenticated } = useAuth();
  const { pathname, navigate } = useRouter();
  const { addToast } = useToast();

  useEffect(() => {
    if (!isAuthenticated) {
      addToast({
        tone: 'info',
        title: 'Authentication required',
        description: 'Sign in or connect your wallet to access this workspace.',
      });
      navigate(`/login?redirect=${encodeURIComponent(pathname)}`, { replace: true });
      return;
    }

    if (requiredRole && user && user.role !== requiredRole) {
      addToast({
        tone: 'warning',
        title: `Restricted to ${requiredRole} accounts`,
        description: `Redirected to your ${user.role} dashboard.`,
      });
      navigate(user.role === 'organization' ? '/organization' : '/researcher', { replace: true });
    }
  }, [isAuthenticated, requiredRole, user, pathname, navigate, addToast]);

  if (!isAuthenticated) {
    return null;
  }

  if (requiredRole && user && user.role !== requiredRole) {
    return null;
  }

  return <>{children}</>;
}
