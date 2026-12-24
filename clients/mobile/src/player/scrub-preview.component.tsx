import { formatTimecode } from '@kromatv/ui/intl';
import { Box, styles, Text, typeSpec as textRoles, useStyles } from '@kromatv/ui/kit';
import { Image } from 'expo-image';
import { radius } from '#mobile/lib/theme';
import { PREVIEW_WIDTH, previewPicture } from './scrub-geometry';
import type { StoryboardTile } from './storyboard-tile';

function PreviewPicture({ tile }: Readonly<{ tile: StoryboardTile }>) {
  const s = useStyles(definition);
  const { height, sheet } = previewPicture(tile);
  return (
    <Box style={[s.picture, { height }]}>
      <Image
        source={{ uri: tile.sheet }}
        contentFit="fill"
        style={{ position: 'absolute', ...sheet }}
      />
    </Box>
  );
}

/** The moment under a finger that drags along a scrub bar: its picture when the
 * title has one, its chapter and its time, `start` points along the bar. */
export function ScrubPreview({
  sec,
  start,
  chapter,
  tile,
}: Readonly<{
  sec: number;
  start: number;
  chapter?: string | null;
  tile?: StoryboardTile | null;
}>) {
  const s = useStyles(definition);
  return (
    <Box style={[s.preview, { start }]}>
      {tile ? <PreviewPicture tile={tile} /> : null}
      <Box style={s.bubble}>
        {chapter ? (
          <Text numberOfLines={1} style={s.chapter}>
            {chapter}
          </Text>
        ) : null}
        <Text style={s.time}>{formatTimecode(sec)}</Text>
      </Box>
    </Box>
  );
}

const definition = styles({
  preview: { absolute: true, bottom: 38, align: 'center', gap: 6, w: PREVIEW_WIDTH },
  picture: {
    w: PREVIEW_WIDTH,
    bg: 'black',
    radius: radius.md,
    border: 'borderStrong',
    overflow: 'hidden',
  },
  bubble: { px: 12, py: 4, bg: 'black/80', radius: radius.md, align: 'center', maxW: '100%' },
  chapter: { color: 'text', fontSize: textRoles.overline.size, fontWeight: '600' },
  time: { color: 'text', fontSize: textRoles.overline.size, fontVariant: ['tabular-nums'] },
});
