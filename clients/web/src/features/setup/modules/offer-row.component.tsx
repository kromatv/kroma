import { useLocale } from '@kromatv/ui';
import { Box, ListRow, styles, Text, useStyles } from '@kromatv/ui/kit';
import { offerWords } from '#web/features/setup/module-offer-words';
import { canChoose, isTaken, type Offer, type OfferState } from '#web/features/setup/module-offers';
import { PickMark } from '#web/features/setup/modules/pick-mark.component';
import { useOfferFacts, useOfferNotes } from '#web/features/setup/modules/use-offer-lines.hook';
import { Image } from '#web/shared/ui';

const sDefinition = styles({
  picked: { bg: 'accentSoft', borderColor: 'accent' },
});

interface OfferRowProps {
  offer: Offer;
  state: OfferState;
  onToggle: () => void;
}

function pickControl({ offer, state, onToggle }: OfferRowProps) {
  return canChoose(offer, state)
    ? ({ role: 'checkbox', checked: isTaken(state), onPress: onToggle } as const)
    : {};
}

function OfferIcon({ icon }: Readonly<{ icon: Offer['module']['icon'] }>) {
  return (
    <Box w={48} h={48} radius="lg" overflow="hidden" bg="tint/6">
      {icon ? <Image src={icon} fit="cover" fill /> : null}
    </Box>
  );
}

function OfferNotes({ offer }: Readonly<{ offer: Offer }>) {
  return useOfferNotes(offer).map((note) => (
    <Text key={note} variant="meta" color="textDim" lines={2}>
      {note}
    </Text>
  ));
}

/** One module on offer. The whole row selects it, unless there is no choice
 * to make. */
export function OfferRow({ offer, state, onToggle }: Readonly<OfferRowProps>) {
  const s = useStyles(sDefinition);
  const words = offerWords(offer, useLocale());
  const facts = useOfferFacts(offer, state);
  return (
    <ListRow.Root
      size="md"
      ground="surface"
      chevron={false}
      style={state === 'picked' ? s.picked : undefined}
      {...pickControl({ offer, state, onToggle })}
    >
      <ListRow.Leading>
        <OfferIcon icon={offer.module.icon} />
      </ListRow.Leading>
      <ListRow.Label>{words.name}</ListRow.Label>
      <ListRow.Hint lines={2}>{words.sentence}</ListRow.Hint>
      <Text variant="meta" color="textDim" lines={1}>
        {facts}
      </Text>
      <OfferNotes offer={offer} />
      <ListRow.Trailing>
        <PickMark state={state} />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}
