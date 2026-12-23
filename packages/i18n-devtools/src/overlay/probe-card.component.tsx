import { Box, placeUnder, Row, Surface, Text } from '@kromatv/ui/kit';
import { useSyncExternalStore } from 'react';
import { Chord, HOLD } from '../panel/chord.component';
import type { Modifier } from '../panel/shortcut';
import type { Lingua } from '../server/host';
import { linguaLink } from '../server/lingua';
import { confirmTarget, editTarget } from './message-target';
import { GRADE_PAINT } from './highlight';
import { onProbe, type Probe, probed } from './probe';
import { answeredBy, renderedWith, unfilled } from './probe-words';
import { useOrigin } from './use-origin.hook';

const WIDTH_PX = 272;
const DOT = 8;

const ALT: readonly Modifier[] = ['alt'];
const ALT_SHIFT: readonly Modifier[] = ['alt', 'shift'];

export interface ProbeCardProps {
  /** The letter that opens the editor on the message, held with `HOLD`. */
  editKey: string;
  /** The letter that confirms its translation as it reads, held with `HOLD`. */
  confirmKey: string;
  /** The letter that opens its page in Lingua, held with `HOLD`. */
  linguaKey: string;
  /** Where the repository translates, `null` where it has no Lingua. */
  lingua: Lingua | null;
}

/** The card naming what drew the string under the pointer, in its own fixed
 *  layer beside it: below where there is room, above where there is not, so it
 *  never leaves the viewport. */
export function ProbeCard(offers: Readonly<ProbeCardProps>) {
  const probe = useSyncExternalStore(onProbe, probed, probed);
  const origin = useOrigin(probe?.origin ?? null);
  if (!probe) {
    return null;
  }

  const holes = unfilled(probe);
  return (
    <div style={{ position: 'fixed', ...beside(probe), width: WIDTH_PX, pointerEvents: 'none' }}>
      <Surface tone="raised" pad="sm" elevated gap={6}>
        <Text variant="meta" font="mono" color="text" lines={2}>
          {probe.key ?? probe.text}
        </Text>
        <Row align="center" gap={7}>
          <Box w={DOT} h={DOT} shrink={0} radius="circle" bg={GRADE_PAINT[probe.grade]} />
          <Text variant="meta" color="textDim" lines={2} shrink={1}>
            {answeredBy(probe, origin?.label)}
          </Text>
        </Row>
        {renderedWith(probe).map(({ name, line }) => (
          <Text key={name} variant="meta" font="mono" color="textMuted" lines={1}>
            {line}
          </Text>
        ))}
        {holes && (
          <Text variant="meta" font="mono" color="danger" lines={2}>
            {holes}
          </Text>
        )}
        {probe.copied ? (
          <Text variant="meta" color="success">
            Key copied
          </Text>
        ) : (
          <Offers probe={probe} {...offers} />
        )}
      </Surface>
    </div>
  );
}

function beside({ left, top, bottom }: Probe) {
  return placeUnder(
    { left, top, width: 0, height: bottom - top },
    { width: window.innerWidth, height: window.innerHeight },
    { minWidth: WIDTH_PX, maxHeight: window.innerHeight },
  );
}

function Offers({
  probe,
  editKey,
  confirmKey,
  linguaKey,
  lingua,
}: Readonly<ProbeCardProps & { probe: Probe }>) {
  const editable = editTarget(probe);
  return (
    <Row align="center" gap={10} wrap>
      {probe.key && <Chord hold={ALT} does="copy" />}
      {probe.origin && <Chord hold={ALT_SHIFT} does="open" />}
      {editable && <Chord hold={HOLD} press={editKey} does="edit" />}
      {confirmTarget(probe) && <Chord hold={HOLD} press={confirmKey} does="confirm" />}
      {linguaLink(lingua, editable) && <Chord hold={HOLD} press={linguaKey} does="Lingua" />}
    </Row>
  );
}
