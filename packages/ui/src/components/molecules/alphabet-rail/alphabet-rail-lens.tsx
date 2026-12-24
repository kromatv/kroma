// The amber lens covering the stretch of letters on screen, and the bubble a
// scrubbing finger drags with it. Both belong to the Root: the lens is one box
// crossing several rows, so no row can draw it.

import { Box } from '#ui/components/atoms/box';
import { Frost, FrostLens, useWearsGlass } from '#ui/components/atoms/frost';
import { Text } from '#ui/components/atoms/text';
import { styles, useStyles } from '#ui/core';
import type { GlideRect } from '#ui/lib/motion/glide-box-types';
import { PAD, ROW_W } from './alphabet-rail-context';

const TRAVEL_MS = 260;
const CHASE_MS = 160;
const BUBBLE = 64;

type LensBox = GlideRect;

const useAccentFill = () => (useWearsGlass() ? 'clear' : 'solid');

function lensFor(lit: [number, number], rowH: number): LensBox {
  const height = (lit[1] - lit[0] + 1) * rowH;
  const width = Math.min(ROW_W, height);
  return {
    x: PAD + (ROW_W - width) / 2,
    y: PAD + lit[0] * rowH,
    width,
    height,
  };
}

function Lens({ box, chase }: Readonly<{ box: LensBox | null; chase: boolean }>) {
  const s = useStyles(sDefinition);
  const fill = useAccentFill();
  return (
    <FrostLens rect={box} durationMs={chase ? CHASE_MS : TRAVEL_MS} style={[s.lens, s[fill]]} />
  );
}

/** The letter under a scrubbing finger, held clear of it. */
function Bubble({ letter, y }: Readonly<{ letter: string; y: number }>) {
  const s = useStyles(sDefinition);
  const fill = useAccentFill();

  return (
    <Frost kind="lens">
      <Box
        absolute
        align="center"
        justify="center"
        radius="xl"
        style={[s.bubble, s[fill], { top: y - BUBBLE / 2 }]}
      >
        <Text selectable={false} variant="subheading" color="accentInk">
          {letter}
        </Text>
      </Box>
    </Frost>
  );
}

const sDefinition = styles({
  bubble: { end: ROW_W + PAD * 2 + 18, w: BUBBLE, h: BUBBLE },
  lens: { absolute: true, radius: 'pill' },
  solid: { bg: 'accent' },
  clear: { bg: 'accent/80' },
});

export { Bubble, Lens, lensFor };
