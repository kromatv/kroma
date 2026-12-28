import { Box, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { CANVAS, type IconDesign } from '../../design/icon-design';
import { useDrag } from '../lib/drag.hook';
import { useIcon } from '../state/studio-context';
import { around, frameOf, type Point, resized, turned } from './stage-geometry';

const HANDLE = 14;
const REACH = 28;

interface HandleProps {
  side: number;
  gesture: string;
  handle: Point;
  onDrag: (from: IconDesign, handle: Point, by: Point) => Partial<IconDesign>;
}

function useHandle({ side, gesture, handle, onDrag }: HandleProps) {
  const { design, change, settle } = useIcon();
  const [from, setFrom] = useState<{ design: IconDesign; handle: Point } | null>(null);
  const scale = CANVAS / side;
  return useDrag({
    onStart: () => setFrom({ design, handle: around(handle, design.turn) }),
    onMove: ({ dx, dy }) =>
      from
        ? change(onDrag(from.design, from.handle, { x: dx * scale, y: dy * scale }), gesture)
        : undefined,
    onEnd: () => {
      setFrom(null);
      settle();
    },
  });
}

function Corner({ side, corner }: Readonly<{ side: number; corner: Point }>) {
  const { width, height } = frameOf(useIcon().design);
  const drag = useHandle({
    side,
    gesture: 'resize',
    handle: { x: (corner.x * width) / 2, y: (corner.y * height) / 2 },
    onDrag: (from, handle, by) => ({ size: resized(from.size, handle, by) }),
  });
  return (
    <Box
      {...drag}
      style={[
        s.handle,
        corner.x === corner.y ? s.falling : s.rising,
        {
          left: `${(corner.x + 1) * 50}%`,
          top: `${(corner.y + 1) * 50}%`,
        },
      ]}
    />
  );
}

function Turner({ side }: Readonly<{ side: number }>) {
  const { height } = frameOf(useIcon().design);
  const drag = useHandle({
    side,
    gesture: 'turn',
    handle: { x: 0, y: -height / 2 - (REACH * CANVAS) / side },
    onDrag: (from, handle, by) => ({ turn: turned(from.turn, handle, by) }),
  });
  return <Box {...drag} style={[s.handle, s.turner]} />;
}

const CORNERS: readonly Point[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
];

const percent = (length: number) => `${(length / CANVAS) * 100}%` as const;

/** The box around the glyph: a corner resizes it, the knob above turns it. */
export function StageFrame({ side }: Readonly<{ side: number }>) {
  const { design } = useIcon();
  const { left, top, width, height } = frameOf(design);
  return (
    <Box
      pointerEvents="box-none"
      style={[
        s.frame,
        {
          left: percent(left),
          top: percent(top),
          width: percent(width),
          height: percent(height),
          transform: [{ rotate: `${design.turn}deg` }],
        },
      ]}
    >
      {CORNERS.map((corner) => (
        <Corner key={`${corner.x} ${corner.y}`} side={side} corner={corner} />
      ))}
      <Turner side={side} />
    </Box>
  );
}

const s = styles({
  frame: { absolute: true, borderWidth: 1, borderColor: 'white/60', borderStyle: 'dashed' },
  handle: {
    absolute: true,
    w: HANDLE,
    h: HANDLE,
    m: -HANDLE / 2,
    radius: 'pill',
    bg: 'white',
    borderWidth: 2,
    borderColor: 'accent',
    touchAction: 'none',
    userSelect: 'none',
  },
  falling: { cursor: 'nwse-resize' },
  rising: { cursor: 'nesw-resize' },
  turner: { left: '50%', top: -REACH, cursor: 'grab' },
});
