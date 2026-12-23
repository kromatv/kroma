import { type ColorValue, type StyleScope, sharedStyle, style, useStyleScope } from '#ui/core';
import { Animated, type ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';

import { motion } from '#ui/core/tokens';
import { a11yState, a11yValue } from '#ui/lib/a11y/a11y';
import { useLoop } from '#ui/lib/motion/loop.hook';
import { ProgressFill } from '#ui/lib/progress/progress-motion.component';

interface ProgressProps {
  /** 0..1. Values outside the range are clamped, so a caller can pass a raw
   *  ratio without guarding against a stale duration of 0. */
  value?: number;
  /** 0..1 of the track already loaded, drawn as a dimmer fill under `value`. A
   *  range trailing `value` is held at `value`: nothing plays before it loads. */
  buffered?: number;
  /** In px. The design uses 6 on a rail tile. */
  thickness?: number;
  color?: ColorValue;
  trackColor?: ColorValue;
  /** Round the ends into a pill. Pass `false` for the flush bar pinned to a
   *  tile's bottom edge. */
  rounded?: boolean;
  indeterminate?: boolean;
  /** Breathe the track ahead of the fill: the bar is stalled on data and still
   *  reports where it stands. Ignored under `indeterminate`, which has no
   *  position to keep. */
  waiting?: boolean;
  /** Names the bar to assistive tech. Pass it inside a named tile too: an
   *  unnamed `progressbar` fails the accessibility audit. */
  label?: string;
}

type Corner = 'pill' | 0;

const SWEEP_MS = motion.duration.slow * 3;
const BREATH_MS = motion.duration.slow * 3;

const BUFFERED_OPACITY = 0.32;
const WAITING_OPACITY = 0.22;

const FULL_WIDTH = style({ end: 0 });

function clamp01(n: number): number {
  if (!Number.isFinite(n)) {
    return 0;
  }
  return Math.min(Math.max(n, 0), 1);
}

interface FillsProps extends Pick<ProgressProps, 'buffered' | 'indeterminate' | 'waiting'> {
  position: number;
  color: ColorValue;
  corner: Corner;
}

function spoken({ position, indeterminate, waiting }: Omit<FillsProps, 'color' | 'corner'>) {
  if (indeterminate) {
    return a11yState({ busy: true });
  }
  const where = a11yValue({ min: 0, max: 100, now: Math.round(position * 100) });
  return waiting ? { ...where, ...a11yState({ busy: true }) } : where;
}

function Sweep({ bar }: Readonly<{ bar: ViewStyle }>) {
  const sweep = useLoop('sweep', SWEEP_MS, true);
  return <Animated.View style={[bar, sweep]} />;
}

function Breath({ bar }: Readonly<{ bar: ViewStyle }>) {
  const breath = useLoop('pulse', BREATH_MS, true);
  return (
    <Box fill opacity={WAITING_OPACITY}>
      <Animated.View style={[bar, FULL_WIDTH, breath]} />
    </Box>
  );
}

function Fills({
  position,
  buffered,
  color,
  corner,
  indeterminate,
  waiting,
}: Readonly<FillsProps>) {
  const scope = useStyleScope();
  const bar = layerStyle(color, corner, scope);
  return (
    <>
      {buffered === undefined ? null : (
        <ProgressFill
          value={Math.max(clamp01(buffered), position)}
          style={layerStyle(color, corner, scope, BUFFERED_OPACITY)}
        />
      )}
      {waiting && !indeterminate ? <Breath bar={bar} /> : null}
      {indeterminate ? <Sweep bar={bar} /> : <ProgressFill value={position} style={bar} />}
    </>
  );
}

/** The determinate bar: a resume position on a tile, a download, an import. The
 *  fill eases to a new value; `indeterminate` sweeps a segment across the track
 *  instead and ignores `value`. */
function Progress({
  value = 0,
  thickness = 6,
  color = 'accent',
  trackColor = 'tint/25',
  rounded = true,
  label,
  ...state
}: Readonly<ProgressProps>) {
  const corner = rounded ? 'pill' : 0;
  const position = clamp01(value);
  return (
    <Box
      h={thickness}
      self="stretch"
      bg={trackColor}
      radius={corner}
      overflow="hidden"
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      {...spoken({ ...state, position })}
    >
      <Fills {...state} position={position} color={color} corner={corner} />
    </Box>
  );
}

export type { ProgressProps };
export { clamp01, Progress };

// Shared by identity across every bar asking for the same paint: styleq keys its
// compiled-style cache on the leaf object, so resolving one per render is a
// guaranteed miss for every bar on a browse grid.
function layerStyle(color: ColorValue, corner: Corner, scope: StyleScope, opacity = 1) {
  return sharedStyle(
    `bar:${color}:${corner}:${opacity}`,
    {
      absolute: true,
      top: 0,
      bottom: 0,
      start: 0,
      bg: color,
      radius: corner,
      opacity,
    },
    scope,
  );
}
