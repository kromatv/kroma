import { formatTimecode } from '@kromatv/ui/intl';
import { Box, styles, Text, fontSizes, useStyles } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';
import type { Transport } from '#mobile/player/engine';
import { ScrubBar } from '#mobile/player/scrub-bar.component';
import { useControlsHold } from './use-controls-hold.hook';

/** The scrub bar of a phone player and its two times. A scrub in flight holds
 * the controls up. */
export function PlayerScrubRow({
  engine,
  onInteract,
  hold,
  tileFor,
  chapters,
}: Readonly<
  Pick<ComponentProps<typeof ScrubBar>, 'tileFor' | 'chapters'> & {
    engine: Omit<Transport, 'player'>;
    onInteract: () => void;
    hold?: () => () => void;
  }
>) {
  const s = useStyles(definition);
  const scrub = useControlsHold(hold);
  const { cur, dur, buffered } = engine;
  return (
    <Box>
      <ScrubBar
        {...{ cur, dur, buffered, tileFor, chapters }}
        onScrubStart={scrub.take}
        onScrubEnd={scrub.give}
        onSeek={(abs) => {
          engine.seekTo(abs);
          onInteract();
        }}
      />
      <Box style={s.timeRow}>
        <Text style={s.time}>{formatTimecode(cur)}</Text>
        <Text style={s.time}>{formatTimecode(dur)}</Text>
      </Box>
    </Box>
  );
}

const definition = styles({
  timeRow: { row: true, between: true, align: 'center', mt: 2 },
  time: { color: 'text/50', fontSize: fontSizes.caption, fontVariant: ['tabular-nums'] },
});
