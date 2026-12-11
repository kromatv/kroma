import { SignInScreen } from '@kromatv/admin';
import type { ProviderId } from '@kromatv/client/sso';
import { ConsoleScreen } from '#mobile/components/console-screen.component';
import { SignInPreview } from '#mobile/components/sign-in-preview.component';
import { testSignIn } from '#mobile/lib/provider-sign-in';
import { useClient } from '#mobile/lib/session';

/** The ways into the server, with a provider's test sign-in run in the
 *  system's authentication session and the preview drawn with the phone's own
 *  sign-in form. */
export default function AdminSignIn() {
  const client = useClient();
  const test = (provider: ProviderId) => testSignIn(client.baseUrl, client, provider);
  return (
    <ConsoleScreen>
      <SignInScreen testSignIn={test} Preview={SignInPreview} />
    </ConsoleScreen>
  );
}
