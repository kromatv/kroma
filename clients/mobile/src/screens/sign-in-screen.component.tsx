import { OnboardingScreen } from '#mobile/components/onboarding-screen.component';
import { SignInStep } from '#mobile/components/sign-in-steps.component';
import { useSignIn } from '#mobile/components/use-sign-in.hook';

/** Every profile remembered on this phone, across all its servers, and the way
 *  into one that is not. */
export default function SignInScreen() {
  const signIn = useSignIn();
  return (
    <OnboardingScreen covers={signIn.covers} onBack={signIn.form.back}>
      <SignInStep signIn={signIn} />
    </OnboardingScreen>
  );
}
