import type { MediaItem, ProgressEntry } from '@kromatv/client/media';
import { continueLabel } from '@kromatv/core';
import { Box, radius as cornerRadius, Icon, styles, Text } from '@kromatv/ui/kit';
import { FadeImage } from '#mobile/components/fade-image.component';
import { WatchedBar } from '#mobile/components/title-page/watched-bar.component';
import { radius, type } from '#mobile/lib/theme';

interface DownloadFaceProps {
  item: MediaItem;
  art: string | null;
  detail: string;
  leftAt?: ProgressEntry;
}

/** What a row of the downloads page shows of its title: the picture under a
 *  play mark and how much of it was watched, the name, and `detail` below it. */
export function DownloadFace({ item, art, detail, leftAt }: Readonly<DownloadFaceProps>) {
  return (
    <>
      <Box>
        <FadeImage uri={art} seed={item.id} radius={radius.sm} style={s.thumb} />
        <Box style={s.playBadge}>
          <Box style={s.playCircle}>
            <Icon name="player-play-filled" size={15} />
          </Box>
        </Box>
        <WatchedBar item={item} progress={leftAt} />
      </Box>
      <Box style={s.text}>
        <Text lines={2} style={s.title}>
          {continueLabel(item).title}
        </Text>
        <Text lines={1} style={s.detail}>
          {detail}
        </Text>
      </Box>
    </>
  );
}

const s = styles({
  thumb: { w: 130, h: 73 },
  playBadge: { absolute: true, top: 0, end: 0, bottom: 0, start: 0, center: true },
  playCircle: { center: true, w: 32, h: 32, bg: 'bg/55', radius: cornerRadius.xl },
  text: { flex: true, gap: 3 },
  title: { ...type.body, fontWeight: '600' },
  detail: { ...type.small },
});
