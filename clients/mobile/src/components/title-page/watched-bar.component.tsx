import type { MediaItem, ProgressEntry } from '@kromatv/client/media';
import { watchedFraction } from '@kromatv/core';
import { Box, radius, styles } from '@kromatv/ui/kit';

/** How much of `item` was watched, over the foot of its picture. Nothing until
 *  it was started. */
export function WatchedBar({
  item,
  progress,
}: Readonly<{ item: MediaItem; progress: ProgressEntry | undefined }>) {
  const share = progress ? watchedFraction({ ...progress, item }) : 0;
  if (share === 0) {
    return null;
  }
  return (
    <Box style={s.track}>
      <Box style={[s.fill, { width: `${share * 100}%` }]} />
    </Box>
  );
}

const s = styles({
  track: {
    absolute: true,
    end: 5,
    bottom: 5,
    start: 5,
    h: 3,
    bg: 'text/30',
    radius: radius.track,
  },
  fill: { h: 3, bg: 'accent', radius: radius.track },
});
