import { Box, Icon, radius as cornerRadius, styles, useStyles } from '@kromatv/ui/kit';
import { radius } from '#mobile/lib/theme';
import { FadeImage } from './fade-image.component';

/** The picture at the head of a row of the downloads screen. */
export function DownloadRowArt({ uri, seed }: Readonly<{ uri: string | null; seed: string }>) {
  const s = useStyles(sDefinition);

  return (
    <Box>
      <FadeImage uri={uri} seed={seed} radius={radius.sm} style={s.thumb} />
      <Box style={s.playBadge}>
        <Box style={s.playCircle}>
          <Icon name="player-play-filled" size={15} />
        </Box>
      </Box>
    </Box>
  );
}

const sDefinition = styles({
  thumb: { w: 130, h: 73 },
  playBadge: { absolute: true, top: 0, end: 0, bottom: 0, start: 0, center: true },
  playCircle: { center: true, w: 32, h: 32, bg: 'bg/55', radius: cornerRadius.xl },
});
