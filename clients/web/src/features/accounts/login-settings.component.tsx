import buildInfo from 'virtual:build-info';
import { SignInSettings } from '#web/features/accounts/login/sign-in-settings.component';

export function LoginSettings() {
  return <SignInSettings info={buildInfo} />;
}
