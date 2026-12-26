import type { ArtOffer, ArtRole } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, Focusable, FocusRing, Icon, Spinner, styles, Text } from '@kromatv/ui/kit';

import { ART_SHAPE } from '#web/features/catalog/artwork/art-shape';
import { ArtworkPicture } from '#web/features/catalog/artwork/artwork-picture.component';
import { offerCaption } from '#web/features/catalog/artwork/offer-languages';

const RADIO = 'radio';
const CHECK = 22;

const s = styles({
  art: { radius: 'md', overflow: 'hidden', bg: 'tint/6' },
  chosen: { fill: true, radius: 'md', borderWidth: 3, borderColor: 'accent' },
  check: { absolute: true, end: 8, bottom: 8, center: true, radius: 'circle', bg: 'accent' },
  picking: { fill: true, center: true, bg: 'overlay' },
});

/** What is happening to a picture offered: nothing, or it is being kept, or
 * another one is and this one waits. */
export type OfferState = 'open' | 'picking' | 'waiting';

function Mark({ current, state }: Readonly<{ current: boolean; state: OfferState }>) {
  if (state === 'picking') {
    return (
      <Box style={s.picking}>
        <Spinner size={28} />
      </Box>
    );
  }
  if (!current) {
    return null;
  }
  return (
    <>
      <Box style={s.chosen} />
      <Box w={CHECK} h={CHECK} style={s.check}>
        <Icon name="check" size={14} thickness={3} color="accentInk" />
      </Box>
    </>
  );
}

function Caption({ language, size }: Readonly<ReturnType<typeof offerCaption>>) {
  return (
    <>
      <Text variant="meta" lines={1} mt={8}>
        {language}
      </Text>
      <Text variant="meta" color="textDim" lines={1}>
        {size}
      </Text>
    </>
  );
}

/** One picture TMDB has for a title: the whole of it is the control, and a
 * press keeps it. The one the title shows wears a tick. */
export function ArtworkOffer({
  role,
  offer,
  state,
  onPick,
}: Readonly<{ role: ArtRole; offer: ArtOffer; state: OfferState; onPick: () => void }>) {
  const t = useT();
  const caption = offerCaption(t, offer);
  return (
    <Focusable
      role={RADIO}
      checked={offer.current}
      label={`${caption.language}, ${caption.size}`}
      inert={state !== 'open'}
      onPress={state === 'open' ? onPick : undefined}
    >
      <FocusRing asChild>
        <Box aspect={ART_SHAPE[role].aspect} style={s.art}>
          <ArtworkPicture role={role} url={offer.previewUrl} />
          <Mark current={offer.current} state={state} />
        </Box>
      </FocusRing>
      <Caption {...caption} />
    </Focusable>
  );
}
