import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { OnboardingScreen } from '#mobile/components/onboarding-screen.component';
import { LinkAsk } from '#mobile/components/open-link/link-ask.component';
import { serverPage } from '#mobile/lib/links/server-page';
import { goBack } from '#mobile/lib/nav';

/** Where a link to a server this phone does not know asks before it goes on. */
export default function OpenLinkScreen() {
  const router = useRouter();
  const { page: asked = '' } = useLocalSearchParams<{ page?: string }>();
  const page = serverPage(asked);
  if (!page) {
    return <Redirect href="/" />;
  }
  return (
    <OnboardingScreen onBack={() => goBack(router)}>
      <LinkAsk key={page.href} page={page} />
    </OnboardingScreen>
  );
}
