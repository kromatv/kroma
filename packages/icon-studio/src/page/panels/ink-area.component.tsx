import { Box, gradient, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { type DragAt, useDrag } from '../lib/drag.hook';
import { inkOf, type Shade } from '../lib/ink-space';

interface AreaProps {
  shade: Shade;
  onChange: (shade: Shade) => void;
  onDone: () => void;
}

const clamped = (value: number) => Math.min(1, Math.max(0, value));

const percent = (share: number) => `${share * 100}%` as const;

function usePlace(onPlace: (across: number, down: number) => void, onDone: () => void) {
  const [box, setBox] = useState({ width: 1, height: 1 });
  const place = ({ startX, startY, dx, dy }: DragAt) =>
    onPlace(clamped((startX + dx) / box.width), clamped((startY + dy) / box.height));
  const drag = useDrag({ onStart: place, onMove: place, onEnd: onDone });
  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    setBox({ width: layout.width, height: layout.height });
  return { ...drag, onLayout };
}

/** Every depth and light of one hue: pale to the left, dark at the foot. */
export function ShadeArea({ shade, onChange, onDone }: Readonly<AreaProps>) {
  const place = usePlace(
    (across, down) => onChange({ ...shade, depth: across, light: 1 - down }),
    onDone,
  );
  const full = inkOf({ hue: shade.hue, depth: 1, light: 1 });
  return (
    <Box {...place} style={[s.area, { backgroundColor: full }]}>
      <Box fill pointerEvents="none" style={gradient(PALE)} />
      <Box fill pointerEvents="none" style={gradient(DARK)} />
      <Box
        pointerEvents="none"
        style={[
          s.thumb,
          {
            left: percent(shade.depth),
            top: percent(1 - shade.light),
            backgroundColor: inkOf(shade),
          },
        ]}
      />
    </Box>
  );
}

/** The hues, red to red. */
export function HueBar({ shade, onChange, onDone }: Readonly<AreaProps>) {
  const place = usePlace((across) => onChange({ ...shade, hue: across * 359.9 }), onDone);
  return (
    <Box {...place} style={[s.hues, gradient(HUES)]}>
      <Box
        pointerEvents="none"
        style={[
          s.thumb,
          {
            left: percent(shade.hue / 360),
            top: '50%',
            backgroundColor: inkOf({ hue: shade.hue, depth: 1, light: 1 }),
          },
        ]}
      />
    </Box>
  );
}

const PALE = 'linear-gradient(90deg, #FFFFFF, rgba(255, 255, 255, 0))';
const DARK = 'linear-gradient(0deg, #000000, rgba(0, 0, 0, 0))';
const HUES = `linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 0]
  .map((hue) => inkOf({ hue, depth: 1, light: 1 }))
  .join(', ')})`;

const THUMB = 18;

const s = styles({
  area: {
    h: 150,
    radius: 'md',
    overflow: 'visible',
    cursor: 'crosshair',
    touchAction: 'none',
    userSelect: 'none',
  },
  hues: { h: 16, radius: 'pill', cursor: 'pointer', touchAction: 'none', userSelect: 'none' },
  thumb: {
    absolute: true,
    w: THUMB,
    h: THUMB,
    m: -THUMB / 2,
    radius: 'pill',
    borderWidth: 3,
    borderColor: 'white',
  },
});
