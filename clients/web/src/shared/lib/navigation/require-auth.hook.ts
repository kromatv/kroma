import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

export function useRequireAuth(): { ready: boolean; authed: boolean } {
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  const href = useRouterState({ select: (s) => s.location.href });

  useEffect(() => {
    if (!ready || user) {
      return;
    }
    // The layout can render again once the location is /login, and would nest that URL in its own
    // `redirect`.
    if (href.startsWith('/login')) {
      return;
    }
    void navigate({ to: '/login', search: { redirect: href }, replace: true });
  }, [ready, user, href, navigate]);

  return { ready, authed: Boolean(user) };
}
