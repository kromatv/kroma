import { Welcome } from '@kromatv/app';
import { useRouter } from 'expo-router';
import { OnboardingBox, OnboardingScreen } from '#mobile/components/onboarding-screen.component';
import { pickPortrait } from '#mobile/lib/device-files';
import { useSession } from '#mobile/lib/session';

/** Where a person lands the first time they come in with an account made for
 *  them, before the home screen. */
export default function WelcomeScreen() {
  const router = useRouter();
  const { user, setUser } = useSession();
  return (
    <OnboardingScreen onBack={null} settings={false}>
      <OnboardingBox>
        {user ? (
          <Welcome
            user={user}
            pickPhoto={pickPortrait}
            onChange={(saved) => setUser({ ...user, ...saved })}
            onDone={() => router.replace('/(app)/(tabs)')}
          />
        ) : null}
      </OnboardingBox>
    </OnboardingScreen>
  );
}
