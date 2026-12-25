import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';

// A fade, not a mask: a masked ancestor forms a backdrop root and every <Frost> beneath it goes
// blind, and React Native has no `maskImage`.

import { Pressable, type ViewStyle } from 'react-native';
import { Icon } from '#ui/components/atoms/icon';
import { FOCUS_BLEED } from '#ui/components/organisms/virtual/clip';
import { FADE, SETTLE_MS } from '#ui/components/organisms/virtual/strip-motion';

import { SHADE, shade } from '#ui/core/tokens';
import { gradient } from '#ui/lib/style/css';
import { useDirection } from '#ui/lib/language/direction';
import { ease } from '#ui/lib/motion/ease';
import { GlideView } from '#ui/lib/motion/glide-view.component';
import { useTDefault } from '#ui/services/i18n';

const EDGE_SHARE = 0.15;
const EDGE_MIN = 88;
const EDGE_MAX = 300;
const EDGE_INSET = 8;

const widthOf = (width: number, scope: StyleScope) =>
  sharedStyle(`rail-edge:width:${width}`, { width }, scope);
export function edgeWidth(row: number): number {
  if (row <= 0) {
    return EDGE_MIN;
  }
  return Math.round(Math.min(EDGE_MAX, Math.max(EDGE_MIN, row * EDGE_SHARE)));
}

// A gradient is linear between its stops, so the smootherstep curve is sampled.
const FADE_CURVE = [
  [0, 0],
  [0.12, 0.01],
  [0.25, 0.1],
  [0.4, 0.32],
  [0.55, 0.59],
  [0.7, 0.84],
  [0.85, 0.97],
  [1, 1],
] as const;

function scrim(fromLeft: boolean, fade: number): string {
  const stops = FADE_CURVE.map(
    ([t, visible]) =>
      `${shade(Number((1 - visible).toFixed(2)))} ${Math.round(FOCUS_BLEED + t * fade)}px`,
  );
  return `linear-gradient(to ${fromLeft ? 'right' : 'left'}, ${SHADE.full} 0px, ${stops.join(', ')})`;
}

function scrimStyle(fromLeft: boolean, fade: number, scope: StyleScope): ViewStyle {
  return sharedStyle(`rail-edge:scrim:${fromLeft}:${fade}`, gradient(scrim(fromLeft, fade)), scope);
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

/** One end of the row: the fade over the row's last tiles, plus the pointer's
 *  paging control. Uses a plain `Pressable`, not `<Focusable>`, so the arrow is
 *  never a stop in the D-pad's own path through the row. */
export function RailEdge({
  side,
  shown,
  arrow,
  onPress,
  width,
}: Readonly<{
  side: 'start' | 'end';
  shown: boolean;
  arrow: boolean;
  onPress: () => void;
  width: number;
}>) {
  const scope = useStyleScope();
  const start = side === 'start';
  const fromLeft = start === (useDirection() === 'ltr');
  return (
    <GlideView
      opacity={shown ? 1 : 0}
      ms={SETTLE_MS}
      easing={ease.out}
      style={[
        s.edge,
        shown && arrow ? s.passThrough : s.inert,
        widthOf(width + FOCUS_BLEED, scope),
        start ? s.edgeStart : s.edgeEnd,
        scrimStyle(fromLeft, width, scope),
      ]}
    >
      <EdgeArrow start={start} shown={arrow} onPress={onPress} />
    </GlideView>
  );
}

const s = styles({
  shown: { opacity: 1 },
  hidden: { opacity: 0 },
  // The row's height, not the clip's, or the scrim bleeds into the title above.
  edge: { absolute: true, top: 0, bottom: 0, justify: 'center', z: 2 },
  passThrough: { pointerEvents: 'box-none' },
  inert: { pointerEvents: 'none' },
  edgeStart: { start: -FOCUS_BLEED, align: 'flex-start', ps: FOCUS_BLEED + EDGE_INSET },
  edgeEnd: { end: -FOCUS_BLEED, align: 'flex-end', pe: FOCUS_BLEED + EDGE_INSET },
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
