// Offline download affordance: idle arrow, live progress ring, done check.
// Long-press (or tap when done) removes the download.

import type { MediaItem } from '@kromatv/client/media';
import { Box, Icon, IconButton, styles, useStyles } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import { useDownloadAction } from './download-action.hook';
import { ProgressRing } from './progress-ring.component';

const RING = 34;

export function DownloadButton({ item, size = 22 }: Readonly<{ item: MediaItem; size?: number }>) {
  const s = useStyles(sDefinition);

  const downloads = useDownloads();
  const { state, onPress } = useDownloadAction(item);
  const eligible = useMemo(() => downloads.canDownload(item), [downloads, item]);
  if (!eligible && state.status === 'none') {
    return null;
  }

  let glyph = <Icon name="download" size={size} thickness={2} />;
  if (state.status === 'downloading') {
    glyph = <ProgressRing progress={state.progress} />;
  } else if (state.status === 'paused') {
    glyph = (
      <Box style={s.pausedBox}>
        <ProgressRing progress={Math.max(0.02, state.progress)} />
        <Box pointerEvents="none" style={s.pausedGlyph}>
          <Icon name="player-pause-filled" size={11} color="textMuted" />
        </Box>
      </Box>
    );
  } else if (state.status === 'queued') {
    glyph = <ProgressRing progress={-1} />;
  } else if (state.status === 'done') {
    glyph = (
      <Box style={s.doneBadge}>
        <Icon name="check" size={size - 6} thickness={2.4} color="accentInk" />
      </Box>
    );
  }

  return (
    <IconButton variant="ghost" diameter={RING} hitSlop={10} onPress={onPress}>
      {glyph}
    </IconButton>
  );
}

const sDefinition = styles({
  pausedBox: { center: true },
  pausedGlyph: { absolute: true, top: 0, end: 0, bottom: 0, start: 0, center: true },
  doneBadge: { center: true, w: RING - 6, h: RING - 6, bg: 'accent', radius: (RING - 6) / 2 },
});
