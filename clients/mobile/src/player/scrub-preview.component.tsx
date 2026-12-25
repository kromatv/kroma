import { StoryboardThumb, type StoryboardTile } from '@kromatv/ui';
import { formatTimecode } from '@kromatv/ui/intl';
import { Box, styles, Text, typeSpec as textRoles } from '@kromatv/ui/kit';
import { radius } from '#mobile/lib/theme';
import { PREVIEW_WIDTH } from './scrub-geometry';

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
  return (
    <Box style={[s.preview, { start }]}>
      {tile ? <StoryboardThumb tile={tile} /> : null}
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

const s = styles({
  preview: { absolute: true, bottom: 38, align: 'center', gap: 6, w: PREVIEW_WIDTH },
  bubble: { px: 12, py: 4, bg: 'black/80', radius: radius.md, align: 'center', maxW: '100%' },
  chapter: { color: 'text', fontSize: textRoles.overline.size, fontWeight: '600' },
  time: { color: 'text', fontSize: textRoles.overline.size, fontVariant: ['tabular-nums'] },
});
