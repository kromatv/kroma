import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { flipped, type Offer, offerState } from '#web/features/setup/module-offers';
import { OfferRow } from '#web/features/setup/modules/offer-row.component';
import { useSetupPicks } from '#web/features/setup/setup-picks.component';

function NoOffer() {
  const t = useT();
  return <Text color="textMuted">{t('setup.modulesNone')}</Text>;
}

/** Every module on offer, each with what the owner chose for it, or the line
 * that says there is none. */
export function OfferList({ all }: Readonly<{ all: readonly Offer[] }>) {
  const picks = useSetupPicks();
  const toggle = ({ installed, module }: Offer) => {
    const id = String(module.id);
    if (installed) {
      picks.setDropped(flipped(picks.dropped, id));
    } else {
      picks.setPicked(flipped(picks.picked, id));
    }
  };
  return (
    <>
      <Box gap={8}>
        {all.map((offer) => (
          <OfferRow
            key={offer.module.id}
            offer={offer}
            state={offerState(offer, picks)}
            onToggle={() => toggle(offer)}
          />
        ))}
      </Box>
      {all.length === 0 ? <NoOffer /> : null}
    </>
  );
}
