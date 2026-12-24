import type { DimensionValue } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { GUTTER } from '#ui/components/organisms/player/lib/metrics';
import { FOCUS_SCALE } from '#ui/components/organisms/player/lib/style';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { NO_OUTLINE } from '#ui/lib/field/field-shell';
import { UpNextFace } from './up-next-face.component';

export interface UpNextItem {
  id: string;
  title: string;
  subtitle?: string;
  posterUrl?: string | null;
  categoryLabel?: string;
}

export interface UpNextCardProps {
  item: UpNextItem;
  /** Handed the card's `item`, so one handler serves the whole sheet rather
   *  than a closure per card. */
  onActivate: (item: UpNextItem) => void;
  /** The first card of an opening sheet takes the focus. */
  autoFocus?: boolean;
  /** False for the parked PEEK, which is a picture of the sheet rather than the
   *  sheet: its cards must not be reachable while the remote drives the chrome. */
  interactive?: boolean;
  width?: DimensionValue;
}

export const UP_NEXT_COLUMNS = 3;
export const UP_NEXT_GAP = 26;

/** The width a card is actually DRAWN at, three across a 1920 stage once the
 * sheet's padding and gaps are taken out - and so the width its artwork should
 * be requested at. The hooks used to ask for no width at all, which serves the
 * original: three full-size stills arrive and the rest of the sheet is still
 * downloading, which on a television looks exactly like art that never loads. */
export const UP_NEXT_ART_W = Math.round(
  (1920 - GUTTER * 2 - UP_NEXT_GAP * (UP_NEXT_COLUMNS - 1)) / UP_NEXT_COLUMNS,
);

const sDefinition = styles({ card: { aspect: 16 / 9, radius: 'xl' } });

/**
 * One card of the up-next sheet: a still with its caption on it.
 *
 * The card is a <Focusable> around its picture, like every tile in the product,
 * so the ring, the lift, the focus scale and the scroll that brings it into view
 * are the kit's. The parked peek draws the same picture with no control around
 * it, so the remote cannot reach it while it drives the chrome.
 */
export function UpNextCard({
  item,
  onActivate,
  autoFocus,
  interactive = true,
  width = '100%',
}: Readonly<UpNextCardProps>) {
  const s = useStyles(sDefinition);
  const face = <UpNextFace item={item} />;
  if (!interactive) {
    return <Box style={[s.card, { width }]}>{face}</Box>;
  }
  return (
    <Focusable
      label={item.title}
      onPress={() => onActivate(item)}
      autoFocus={autoFocus}
      focusScale={FOCUS_SCALE}
      style={[s.card, { width }, NO_OUTLINE]}
    >
      {face}
    </Focusable>
  );
}
