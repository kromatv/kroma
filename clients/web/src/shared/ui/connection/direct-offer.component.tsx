import { useT } from '@kromatv/ui';
import { Box, Button, Callout, classes, IconButton, styles, useStyles } from '@kromatv/ui/kit';
import { useDirectOffer } from '#web/shared/ui/connection/direct-offer.hook';

// Fixed over the page, so it reads the same beside the rail and under the
// phone top bar; `env()` has no React Native spelling.
const sDefinition = styles({
  dock: {
    position: 'fixed',
    start: 16,
    end: 16,
    bottom: 'max(1rem, env(safe-area-inset-bottom))',
    zIndex: 45,
    display: 'flex',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  card: { width: '100%', maxWidth: 560, pointerEvents: 'auto' },
});

const DETAILS = {
  idle: 'connection.directOfferDetail',
  trying: 'connection.directOfferDetail',
  failed: 'connection.directOfferFailed',
} as const;

/** Offers the direct route when the server places this browser on its network
 * and only the browser's permission is missing. The button is what raises the
 * browser's prompt, so the prompt follows a press. */
export function DirectOffer() {
  const t = useT();
  const s = useStyles(sDefinition);
  const offer = useDirectOffer();
  if (!offer.offered) {
    return null;
  }
  return (
    <div className={classes(s.dock)}>
      <Box style={s.card} radius="md" bg="surface2">
        <Callout.Root tone="accent" icon="router">
          <Callout.Title>{t('connection.directOfferTitle')}</Callout.Title>
          <Callout.Detail>{t(DETAILS[offer.attempt])}</Callout.Detail>
          <Callout.Actions>
            <OfferButtons {...offer} />
          </Callout.Actions>
        </Callout.Root>
      </Box>
    </div>
  );
}

function OfferButtons({ attempt, connect, dismiss }: Readonly<ReturnType<typeof useDirectOffer>>) {
  const t = useT();
  return (
    <>
      <Button
        size="sm"
        label={t('connection.directOfferAction')}
        loading={attempt === 'trying'}
        onPress={() => void connect()}
      />
      <IconButton
        variant="ghost"
        control="sm"
        icon="x"
        label={t('connection.directOfferDismiss')}
        onPress={dismiss}
      />
    </>
  );
}
