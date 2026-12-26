import { Pressable } from 'react-native';
import { Icon } from '#ui/components/atoms/icon';
import { FADE, SETTLE_MS } from '#ui/components/organisms/virtual/strip-motion';
import { styles } from '#ui/core';
import { ease } from '#ui/lib/motion/ease';
import { GlideView } from '#ui/lib/motion/glide-view.component';
import { useTDefault } from '#ui/services/i18n';

const EDGE_SHARE = 0.15;
const EDGE_MIN = 88;
const EDGE_MAX = 300;
const EDGE_INSET = 8;

/** How far into a row of this width its ends fade, in px. */
export function edgeWidth(row: number): number {
  if (row <= 0) {
    return EDGE_MIN;
  }
  return Math.round(Math.min(EDGE_MAX, Math.max(EDGE_MIN, row * EDGE_SHARE)));
}

function EdgeArrow({
  start,
  shown,
  onPress,
}: Readonly<{ start: boolean; shown: boolean; onPress: () => void }>) {
  const t = useTDefault();
  return (
    <Pressable
      // react-native-web's <Pressable> reads `tabIndex` only: `focusable={false}` leaves it in the
      // tab order.
      tabIndex={-1}
      accessibilityRole="button"
      accessibilityLabel={start ? t('common.showPrevious') : t('common.showNext')}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.arrow,
        shown ? s.shown : s.hidden,
        FADE,
        hovered ? s.arrowHover : null,
        pressed ? s.arrowPressed : null,
      ]}
    >
      <Icon name={start ? 'chevron-left' : 'chevron-right'} size={24} color="text" />
    </Pressable>
  );
}

/** One end of the row: the pointer's paging control. Uses a plain `Pressable`,
 *  not `<Focusable>`, so the arrow is never a stop in the D-pad's own path
 *  through the row. */
export function RailEdge({
  side,
  shown,
  arrow,
  onPress,
}: Readonly<{
  side: 'start' | 'end';
  shown: boolean;
  arrow: boolean;
  onPress: () => void;
}>) {
  const start = side === 'start';
  return (
    <GlideView
      opacity={shown ? 1 : 0}
      ms={SETTLE_MS}
      easing={ease.out}
      style={[s.edge, shown && arrow ? s.passThrough : s.inert, start ? s.edgeStart : s.edgeEnd]}
    >
      <EdgeArrow start={start} shown={arrow} onPress={onPress} />
    </GlideView>
  );
}

const s = styles({
  shown: { opacity: 1 },
  hidden: { opacity: 0 },
  edge: { absolute: true, top: 0, bottom: 0, justify: 'center', z: 2 },
  passThrough: { pointerEvents: 'box-none' },
  inert: { pointerEvents: 'none' },
  edgeStart: { start: EDGE_INSET },
  edgeEnd: { end: EDGE_INSET },
  arrow: {
    w: 44,
    h: 44,
    radius: 'pill',
    center: true,
    bg: 'tint/12',
    border: 'borderStrong',
  },
  arrowHover: { bg: 'tint/20' },
  arrowPressed: { bg: 'tint/28', transform: [{ scale: 0.94 }] },
});
