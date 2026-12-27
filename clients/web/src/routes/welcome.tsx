import { createFileRoute } from '@tanstack/react-router';
import { WelcomePage } from '#web/features/accounts/welcome/welcome-page.component';
import { useRequireAuth } from '#web/shared/lib/navigation/require-auth.hook';
import { safeRedirect } from '#web/shared/lib/navigation/safe-redirect';

export const Route = createFileRoute('/welcome')({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => ({
    redirect: safeRedirect(s.redirect),
  }),
  component: WelcomeRoute,
});

function WelcomeRoute() {
  const { ready, authed } = useRequireAuth();
  const { redirect } = Route.useSearch();
  return ready && authed ? <WelcomePage next={redirect} /> : null;
}
