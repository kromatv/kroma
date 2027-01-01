import { Box, type BoxProps, Focusable, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { CANVAS } from '../../design/icon-design';
import { pictureOf } from '../../design/icon-svg';
import { useDrag } from '../lib/drag.hook';
import { pictureUrl } from '../lib/picture';
import { useIcon } from '../state/studio-context';
import { LivePicture } from './live-picture.component';
import { StageFrame } from './stage-frame.component';
import { moved } from './stage-geometry';

const STEP = 4;
const ROUNDED = 0.22;

const ARROWS = new Map([
  ['ArrowLeft', { x: -STEP, y: 0 }],
  ['ArrowRight', { x: STEP, y: 0 }],
  ['ArrowUp', { x: 0, y: -STEP }],
  ['ArrowDown', { x: 0, y: STEP }],
]);

function useMoving(side: number) {
  const { design, change, settle } = useIcon();
  const [from, setFrom] = useState<{ x: number; y: number } | null>(null);
  const scale = CANVAS / side;
  const handlers = useDrag({
    onStart: () => setFrom({ x: design.x, y: design.y }),
    onMove: ({ dx, dy }) =>
      from ? change(moved(from, { x: dx * scale, y: dy * scale }), 'move') : undefined,
    onEnd: () => {
      setFrom(null);
      settle();
    },
  });
  return { handlers, moving: from !== null };
}

function useNudge(): BoxProps['onKeyDown'] {
  const { change } = useIcon();
  return (event) => {
    const by = ARROWS.get(event.nativeEvent.key);
    if (by) {
      event.preventDefault();
      change(({ x, y }) => ({ x: x + by.x, y: y + by.y }), 'arrows');
    }
  };
}

function Guides() {
  const { design } = useIcon();
  return (
    <>
      {design.x === 0 ? <Box style={[s.guide, s.upright]} /> : null}
      {design.y === 0 ? <Box style={[s.guide, s.level]} /> : null}
    </>
  );
}

/** The icon at the size it is worked on, `side` wide: the glyph is dragged,
 *  resized and turned on it, or moved with the arrow keys. */
export function Stage({ side }: Readonly<{ side: number }>) {
  const { design } = useIcon();
  const { handlers, moving } = useMoving(side);
  const nudge = useNudge();
  const corners = { borderRadius: Math.round(side * ROUNDED) };
  return (
    <Box w={side} h={side} onKeyDown={nudge}>
      <Focusable
        label="The icon. Drag it, or press the arrow keys to move it"
        // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `image` as the ARIA `img`.
        role="image"
        style={[s.focus, corners]}
      />
      <Box {...handlers} style={[s.canvas, corners, moving ? s.held : null]}>
        <Box fill pointerEvents="none">
          <LivePicture src={pictureUrl(pictureOf(design))} />
          {moving ? <Guides /> : null}
        </Box>
      </Box>
      <StageFrame side={side} />
    </Box>
  );
}

const s = styles({
  focus: { absolute: true, inset: 0 },
  canvas: {
    absolute: true,
    inset: 0,
    overflow: 'hidden',
    cursor: 'grab',
    userSelect: 'none',
    touchAction: 'none',
  },
  held: { cursor: 'grabbing' },
  guide: { absolute: true, bg: 'accent', pointerEvents: 'none' },
  upright: { top: 0, bottom: 0, start: '50%', w: 1 },
  level: { start: 0, end: 0, top: '50%', h: 1 },
});
