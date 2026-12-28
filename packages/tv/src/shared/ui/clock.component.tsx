import { Box, Text } from '@kromatv/ui/kit';
import { useClock } from '#tv/shared/ui/use-clock.hook';

const HEADER_CENTRE = 70;

/** The live wall clock, as every screen header draws it. */
export function WallClock() {
  return (
    <Text variant="labelTv" tabular onArt>
      {useClock()}
    </Text>
  );
}

/** The wall clock pinned top-right, on the browse bar's centre line, for a screen without that bar. */
export function ScreenClock() {
  return (
    <Box
      absolute
      top={0}
      end={64}
      h={HEADER_CENTRE * 2}
      justify="center"
      z={20}
      pointerEvents="none"
    >
      <WallClock />
    </Box>
  );
}
