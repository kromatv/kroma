import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { OnboardingScreen } from '#mobile/components/onboarding-screen.component';
import { LinkAsk } from '#mobile/components/open-link/link-ask.component';
import { LinkGoesOn } from '#mobile/components/open-link/link-goes-on.component';
import { invitationAt } from '#mobile/lib/invitation';
import { serverPage } from '#mobile/lib/links/server-page';
import { goBack } from '#mobile/lib/nav';
import { useSession } from '#mobile/lib/session';

/** Where a link leaves the server the phone is on. It asks before it goes on,
 *  except to one that a profile of this phone is on. */
export default function OpenLinkScreen() {
  const router = useRouter();
  const { accounts, status } = useSession();
  const { page: asked = '' } = useLocalSearchParams<{ page?: string }>();
  const page = serverPage(asked);
  if (!page) {
    return <Redirect href="/" />;
  }
  if (status === 'booting') {
    return null;
  }
  const kept = accounts.some(({ serverUrl }) => serverUrl === page.origin);
  const Way = kept && !invitationAt(page) ? LinkGoesOn : LinkAsk;
  return (
    <OnboardingScreen onBack={() => goBack(router)}>
      <Way key={page.href} page={page} />
    </OnboardingScreen>
  );
}
