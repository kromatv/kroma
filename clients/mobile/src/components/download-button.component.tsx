// Offline download affordance: idle arrow, live progress ring, done check.
// Long-press (or tap when done) removes the download.

import type { MediaItem } from '@kromatv/client/media';
import { Box, Icon, IconButton, styles, useStyles } from '@kromatv/ui/kit';
import type { DownloadState } from '#mobile/lib/downloads';
import { useDownloadAction } from './download-action.hook';
import { ProgressRing } from './progress-ring.component';

const RING = 34;

type Drawn = Readonly<{ state: DownloadState; size: number }>;

function PausedGlyph({ progress }: Readonly<{ progress: number }>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={s.pausedBox}>
      <ProgressRing progress={Math.max(0.02, progress)} />
      <Box pointerEvents="none" style={s.pausedGlyph}>
        <Icon name="player-pause-filled" size={11} color="textMuted" />
      </Box>
    </Box>
  );
}

function DoneGlyph({ size }: Readonly<{ size: number }>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={s.doneBadge}>
      <Icon name="check" size={size - 6} thickness={2.4} color="accentInk" />
    </Box>
  );
}

function Glyph({ state, size }: Drawn) {
  switch (state.status) {
    case 'downloading':
      return <ProgressRing progress={state.progress} />;
    case 'queued':
      return <ProgressRing progress={-1} />;
    case 'paused':
      return <PausedGlyph progress={state.progress} />;
    case 'done':
      return <DoneGlyph size={size} />;
    default:
      return (
        <Icon name={state.status === 'waiting' ? 'clock' : 'download'} size={size} thickness={2} />
      );
  }
}

export function DownloadButton({ item, size = 22 }: Readonly<{ item: MediaItem; size?: number }>) {
  const { state, offered, onPress } = useDownloadAction(item);
  if (!offered) {
    return null;
  }
  return (
    <IconButton variant="ghost" diameter={RING} hitSlop={10} onPress={onPress}>
      <Glyph state={state} size={size} />
    </IconButton>
  );
}

const sDefinition = styles({
  pausedBox: { center: true },
  pausedGlyph: { absolute: true, top: 0, end: 0, bottom: 0, start: 0, center: true },
  doneBadge: { center: true, w: RING - 6, h: RING - 6, bg: 'accent', radius: (RING - 6) / 2 },
});
