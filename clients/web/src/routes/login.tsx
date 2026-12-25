import { createFileRoute } from '@tanstack/react-router';
import { LoginGate } from '#web/features/accounts/auth-gate.component';
import { useLoginReturn } from '#web/features/accounts/use-login-return.hook';
import { safeRedirect } from '#web/shared/lib/navigation/safe-redirect';

export const Route = createFileRoute('/login')({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => ({
    redirect: safeRedirect(s.redirect),
  }),
  component: LoginPage,
});

function LoginPage() {
  useLoginReturn(Route.useSearch().redirect);
  return <LoginGate />;
}
