import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { PublicScreen } from '#web/features/accounts/public-screen.component';
import { Spinner } from '#web/features/accounts/spinner.component';
import { SsoClaim } from '#web/features/accounts/sso/sso-claim.component';
import { claimMethods, ssoWords } from '#web/features/accounts/sso/sso-ending';
import { SsoMessage } from '#web/features/accounts/sso/sso-message.component';
import { useSsoClaim } from '#web/features/accounts/sso/use-sso-claim.hook';
import { type SsoAddress, useSsoReturn } from '#web/features/accounts/sso/use-sso-return.hook';

const COLUMN = 380;

function Collecting() {
  const t = useT();
  return (
    <PublicScreen>
      <Spinner />
      <Text variant="body" color="textMuted" mt={20}>
        {t('sso.collecting')}
      </Text>
    </PublicScreen>
  );
}

/** Where a provider sends a person back to. Collects the flow this tab began
 * with the code the address carries, then signs in, hands the result to the
 * page that asked for it, or says why nobody was signed in. */
export function SsoReturn(address: Readonly<SsoAddress>) {
  const t = useT();
  const { ending, setEnding, config, providerId } = useSsoReturn(address);
  const words = ssoWords(t, config, providerId);
  const claim = useSsoClaim({ words, onEnding: setEnding });
  if (!ending) {
    return <Collecting />;
  }
  const { keys } = ending;
  const claiming = claim.open && keys;
  return (
    <PublicScreen>
      <Box w="100%" maxW={COLUMN} align="center" gap={claiming ? 20 : 16}>
        {claiming ? (
          <SsoClaim claim={claim} keys={keys} words={words} methods={claimMethods(config)} />
        ) : (
          <SsoMessage ending={ending} words={words} onClaim={claim.start} />
        )}
      </Box>
    </PublicScreen>
  );
}
