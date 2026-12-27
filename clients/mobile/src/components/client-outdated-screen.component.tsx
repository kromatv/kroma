import { Button, Text } from '@kromatv/ui/kit';
import {
  OnboardingBox,
  OnboardingScreen,
  OnboardingTitle,
} from '#mobile/components/onboarding-screen.component';
import { buildInfo } from '#mobile/lib/build-info';
import { useT } from '#mobile/lib/i18n';
import { useSession } from '#mobile/lib/session';

/** The one screen an app too old for its server shows, in place of the tabs,
 *  and the way to another profile, which may be on another server. */
export function ClientOutdatedScreen({ server }: Readonly<{ server: string }>) {
  const t = useT();
  const { switchProfile } = useSession();
  return (
    <OnboardingScreen onBack={null} settings={false}>
      <OnboardingBox>
        <OnboardingTitle
          title={t('compat.clientOutdatedTitle')}
          subtitle={t('compat.clientOutdated', { client: buildInfo.version, server })}
        />
        <Text variant="body" color="textDim" textAlign="center">
          {t('compat.howToUpdateMobile')}
        </Text>
        <Button
          variant="glass"
          icon="users"
          label={t('nav.changeProfile')}
          onPress={switchProfile}
        />
      </OnboardingBox>
    </OnboardingScreen>
  );
}
