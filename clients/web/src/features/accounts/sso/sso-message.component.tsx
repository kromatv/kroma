import { useT } from '@kromatv/ui';
import { Button, Text } from '@kromatv/ui/kit';
import type { SsoEnding, SsoWords } from '#web/features/accounts/sso/sso-ending';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

function WayOut({ signedIn }: Readonly<{ signedIn: boolean }>) {
  const t = useT();
  return (
    <Button
      variant="ghost"
      size="sm"
      label={signedIn ? t('sso.continue') : t('sso.backToSignIn')}
      asChild
    >
      <RouteLink to={signedIn ? '/' : '/login'} replace />
    </Button>
  );
}

function Reference({ reason }: Readonly<{ reason: string }>) {
  const t = useT();
  return (
    <Text variant="meta" color="textMuted" textAlign="center">
      {t('sso.reference', { reason })}
    </Text>
  );
}

interface SsoMessageProps {
  ending: SsoEnding;
  words: SsoWords;
  onClaim: () => void;
}

/** Why nobody was signed in, and what the person can do about it. */
export function SsoMessage({ ending, words, onClaim }: Readonly<SsoMessageProps>) {
  const t = useT();
  const { message, reason, said, keys } = ending;
  return (
    <>
      <Text variant="heading" accessibilityRole="header" textAlign="center">
        {t(`sso.${message}.title`, words)}
      </Text>
      <Text variant="body" color="textMuted" textAlign="center">
        {said ?? t(`sso.${message}.body`, words)}
      </Text>
      {reason ? <Reference reason={reason} /> : null}
      {keys ? (
        <Button
          block
          size="md"
          variant="glass"
          icon="link"
          label={t('sso.haveAccount')}
          onPress={onClaim}
        />
      ) : null}
      <WayOut signedIn={message === 'claimFailed'} />
    </>
  );
}
