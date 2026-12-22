import type { MediaItem } from '@kromatv/client/media';
import { continueLabel } from '@kromatv/core';
import { Box, radius as cornerRadius, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { FadeImage } from '#mobile/components/fade-image.component';
import { radius, type } from '#mobile/lib/theme';

interface DownloadFaceProps {
  item: MediaItem;
  art: string | null;
  detail: string;
}

/** What a row of the downloads page shows of its title: the picture under a
 *  play mark, the name, and `detail` below it. */
export function DownloadFace({ item, art, detail }: Readonly<DownloadFaceProps>) {
  const s = useStyles(sDefinition);

  return (
    <>
      <Box>
        <FadeImage uri={art} seed={item.id} radius={radius.sm} style={s.thumb} />
        <Box style={s.playBadge}>
          <Box style={s.playCircle}>
            <Icon name="player-play-filled" size={15} />
          </Box>
        </Box>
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

const sDefinition = styles({
  thumb: { w: 130, h: 73 },
  playBadge: { absolute: true, top: 0, end: 0, bottom: 0, start: 0, center: true },
  playCircle: { center: true, w: 32, h: 32, bg: 'bg/55', radius: cornerRadius.xl },
  text: { flex: true, gap: 3 },
  title: { ...type.body, fontWeight: '600' },
  detail: { ...type.small },
});
