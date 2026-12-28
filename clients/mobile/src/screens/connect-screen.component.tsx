import { Button } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { OnboardingField } from '#mobile/components/onboarding-field.component';
import {
  OnboardingBox,
  OnboardingScreen,
  OnboardingTitle,
} from '#mobile/components/onboarding-screen.component';
import { useServerAddress } from '#mobile/components/use-server-address.hook';
import { useT } from '#mobile/lib/i18n';
import { goBack } from '#mobile/lib/nav';

/** Adds a server by its address, for one the search on the network does not
 *  find. */
export default function ConnectScreen() {
  const t = useT();
  const router = useRouter();
  const server = useServerAddress();
  return (
    <OnboardingScreen onBack={() => goBack(router)}>
      <OnboardingBox>
        <OnboardingTitle title={t('connect.addServerTitle')} />
        <OnboardingField
          icon="server-2"
          label={t('connect.serverAddress')}
          example={t('connect.serverPlaceholder')}
          hint={t('connect.serverAddressHint')}
          error={server.error}
          value={server.address}
          onValueChange={server.edit}
          onSubmit={() => void server.submit()}
        />
        <Button
          label={server.busy ? t('connect.connectingServer') : t('connect.connect')}
          onPress={() => void server.submit()}
          loading={server.busy}
          disabled={!server.address.trim()}
        />
      </OnboardingBox>
    </OnboardingScreen>
  );
}
