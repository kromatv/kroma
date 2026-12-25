import type { AuthConfig } from '@kromatv/client/accounts';
import { createFileRoute } from '@tanstack/react-router';
import { useDeferredValue } from 'react';
import { LoginGate } from '#web/features/accounts/auth-gate.component';
import { useLoginReturn } from '#web/features/accounts/use-login-return.hook';
import { safeRedirect } from '#web/shared/lib/navigation/safe-redirect';

const UNREACHABLE_CONFIG: AuthConfig = { publicUserList: true, hasAccounts: true };

export const Route = createFileRoute('/login')({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => ({
    redirect: safeRedirect(s.redirect),
  }),
  loader: ({ context: { runtime, queryClient } }) => {
    const { signIn, splash } = runtime.queries.serverQueries;
    void queryClient.query(splash()).catch(() => undefined);
    return queryClient.query(signIn()).catch(() => UNREACHABLE_CONFIG);
  },
  component: LoginPage,
});

function LoginPage() {
  useLoginReturn(Route.useSearch().redirect);
  const config = Route.useLoaderData();
  const drawn = useDeferredValue(true, false);
  return drawn ? <LoginGate config={config} /> : null;
}
