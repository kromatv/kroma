import { SignInScreen } from '@kromatv/admin';
import type { ProviderId } from '@kromatv/client/sso';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { LoginPreview } from '#web/features/accounts/login-preview.component';
import { takeOutcome } from '#web/shared/lib/accounts/sso-flow';
import { useAuthFlows } from '#web/shared/lib/accounts/use-auth-flows.hook';

export const Route = createFileRoute('/admin/sign-in')({ component: SignInRoute });

function SignInRoute() {
  const flows = useAuthFlows();
  const [arrived] = useState(() => takeOutcome('test'));
  const testSignIn = (provider: ProviderId) =>
    flows.test(provider, { returnTo: '/admin/sign-in' }).then((end) => (end ? end.result : null));
  return <SignInScreen testSignIn={testSignIn} arrived={arrived} Preview={LoginPreview} />;
}
