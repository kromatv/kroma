import { Button, Field } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import {
  OnboardingBox,
  OnboardingScreen,
  OnboardingTitle,
} from '#mobile/components/onboarding-screen.component';
import { ErrorBanner } from '#mobile/components/ui';
import { type ServerAddress, useServerAddress } from '#mobile/components/use-server-address.hook';
import { useT } from '#mobile/lib/i18n';

/** Adds a server by its address, for one the search on the network does not
 *  find. */
export default function ConnectScreen() {
  const t = useT();
  const router = useRouter();
  const server = useServerAddress();
  return (
    <OnboardingScreen onBack={router.canGoBack() ? () => router.back() : undefined}>
      <OnboardingBox>
        <OnboardingTitle title={t('connect.addServerTitle')} />
        <AddressField server={server} />
        <ErrorBanner message={server.error} />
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

function AddressField({ server }: Readonly<{ server: ServerAddress }>) {
  const t = useT();
  const label = t('connect.serverPlaceholder');
  return (
    <Field.Root label={label} hideLabel value={server.address} onValueChange={server.edit}>
      <Field.Input
        icon="server-2"
        placeholder={label}
        keyboardType="url"
        autoComplete="url"
        autoFocus
        onSubmit={() => void server.submit()}
      />
    </Field.Root>
  );
}
