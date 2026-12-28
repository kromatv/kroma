import { continueLabel } from '@kromatv/core';
import { Box, radius as cornerRadius, Icon, IconButton, styles } from '@kromatv/ui/kit';
import { ProgressRing } from '#mobile/components/progress-ring.component';
import type { Transfer } from './transfers';
import { useTurn } from './turn.hook';

const DIAMETER = 36;
const THICKNESS = 2.5;

type Turn = NonNullable<ReturnType<typeof useTurn>>;

function TurnButton({ turn, title }: Readonly<{ turn: Turn; title: string }>) {
  return (
    <IconButton
      variant="ghost"
      icon={turn.icon}
      label={`${turn.label} · ${title}`}
      diameter={44}
      glyph={14}
      onPress={turn.run}
    />
  );
}

/** The share of a transfer that is done, around the button that pauses it or
 *  takes it up again. One that waits its turn wears a clock. */
export function TransferRing({ transfer }: Readonly<{ transfer: Transfer }>) {
  const { item, mode, progress } = transfer;
  const turn = useTurn(transfer);
  if (!turn) {
    return (
      <Box style={s.ring}>
        <Box style={s.waiting}>
          <Icon name="clock" size={14} color="textMuted" />
        </Box>
      </Box>
    );
  }
  return (
    <Box style={s.ring}>
      <Box pointerEvents="none" style={s.over}>
        <ProgressRing
          progress={mode === 'paused' ? Math.max(0, progress) : progress}
          size={DIAMETER}
          thickness={THICKNESS}
        />
      </Box>
      <TurnButton turn={turn} title={continueLabel(item).title} />
    </Box>
  );
}

const s = styles({
  ring: { center: true, w: 44, h: 44 },
  waiting: {
    center: true,
    w: DIAMETER,
    h: DIAMETER,
    border: 'borderStrong',
    borderWidth: THICKNESS,
    radius: cornerRadius.pill,
  },
  over: { absolute: true, top: 0, end: 0, bottom: 0, start: 0, center: true },
});
