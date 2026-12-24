import { useT } from '@kromatv/ui';
import { Box, Icon, Text, useFocusNav } from '@kromatv/ui/kit';
import { useNav, useParams } from '#tv/shared/navigation/router';
import { AuthScreen } from '#tv/shared/ui';
import { AccountAvatar } from './account-avatar.component';
import { PinEntry } from './pin-entry.component';
import { usePinUnlock } from './use-pin-unlock.hook';

/** Unlocks a remembered profile behind its PIN (route `pin`), against the account's own server. */
export function TvPin() {
  const nav = useNav();
  const t = useT();
  const { account, next } = useParams('pin');
  const unlock = usePinUnlock({ account, next });
  useFocusNav({ onBack: nav.back });

  return (
    <AuthScreen>
      <AccountAvatar account={account} size={118} roundness={0.25} />
      <Text variant="headingTv" mt={24} mb={4}>
        {account.user.username}
      </Text>
      <Box row align="center" gap={8}>
        <Icon name="lock" size={24} color="accentText" />
        <Text variant="labelTv" color="textDim">
          {t('pin.verifySubtitle')}
        </Text>
      </Box>
      <PinEntry label={t('pin.verifySubtitle')} onSubmit={unlock} wrongKey="auth.pinIncorrect" />
      <Text variant="metaTv" mt={28} color="text/38">
        {t('pin.backHint')}
      </Text>
    </AuthScreen>
  );
}
