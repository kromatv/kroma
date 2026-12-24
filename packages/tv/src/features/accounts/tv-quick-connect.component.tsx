import { useT } from '@kromatv/ui';
import { Box, Spinner, Text, useFocusNav } from '@kromatv/ui/kit';
import { useConnection } from '#tv/shared/providers/connection';
import { useNav } from '#tv/shared/navigation/router';
import { AuthScreen, GATE_MARK, KromaMark } from '#tv/shared/ui';
import { PairingSteps } from './quick-connect/pairing-steps.component';
import { usePairing } from './quick-connect/use-pairing.hook';

/**
 * Quick Connect (route `quick`): shows a code + QR that an already-signed-in user
 * approves from the web/mobile app, pairing the profile on the next poll.
 */
export function TvQuickConnect() {
  const nav = useNav();
  const t = useT();
  useFocusNav({ onBack: nav.back });

  return (
    <AuthScreen>
      <Box mb={36}>
        <KromaMark size={GATE_MARK} />
      </Box>
      <Text variant="titleTv" mb={16}>
        {t('connect.quickConnect')}
      </Text>
      <ServerPill />
      <PairingStatus />
      <Text variant="metaTv" mt={24} color="textDim">
        {t('connect.backToProfiles')}
      </Text>
    </AuthScreen>
  );
}

function PairingStatus() {
  const t = useT();
  const { shown, unavailable } = usePairing();
  if (unavailable) {
    return (
      <Text variant="leadTv" color="danger">
        {t('connect.quickConnectUnavailable')}
      </Text>
    );
  }
  return shown ? <PairingSteps {...shown} /> : <Spinner size={40} thickness={3} />;
}

function ServerPill() {
  const { activeServerName } = useConnection();
  return (
    <Box
      row
      align="center"
      gap={10}
      mb={28}
      px={16}
      py={9}
      radius="pill"
      border="border"
      bg="white/5"
    >
      <Box w={8} h={8} radius="pill" bg="accent" />
      <Text variant="labelTv" color="text/88">
        {activeServerName ?? 'KROMA'}
      </Text>
    </Box>
  );
}
