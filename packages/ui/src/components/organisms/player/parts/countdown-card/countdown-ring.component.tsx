import { Box } from '#ui/components/atoms/box';
import { clamp01 } from '#ui/components/atoms/progress';
import { ProgressRing } from '#ui/components/atoms/progress-ring';
import { Text } from '#ui/components/atoms/text';
import type { Px } from '#ui/components/organisms/player/lib/metrics';
import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';

export interface RingSize {
  ring: number;
  thickness: number;
  disc: number;
  digits: number;
}

const sDefinition = styles({
  digits: {
    font: 'ui',
    fontWeight: '700',
    color: 'white',
    fontVariant: ['tabular-nums'],
  },
});

const sizeOf = (fontSize: number, scope: StyleScope) =>
  sharedStyle(`countdown-card:size:${fontSize}`, { fontSize }, scope);

interface CountdownRingProps {
  secondsLeft: number;
  total: number;
  size: RingSize;
  px: Px;
}

/** The seconds left inside the ring they drain. */
export function CountdownRing({ secondsLeft, total, size, px }: Readonly<CountdownRingProps>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  return (
    <Box w={px(size.ring)} h={px(size.ring)} center>
      <Box absolute>
        <ProgressRing
          value={total > 0 ? clamp01(secondsLeft / total) : 0}
          size={px(size.ring)}
          thickness={px(size.thickness)}
          track="rgba(255, 255, 255, 0.14)"
          fill="accent"
        />
      </Box>
      <Box w={px(size.disc)} h={px(size.disc)} center radius="circle" bg="playerSurface">
        <Text style={[s.digits, sizeOf(px(size.digits), scope)]}>{String(secondsLeft)}</Text>
      </Box>
    </Box>
  );
}
