import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import { StoryboardThumb } from '#ui/components/organisms/player/parts/storyboard-thumb';
import { sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { formatTimecode } from '#ui/lib/language/intl';
import type { StoryboardTile } from '#ui/services/storyboard.hook';

const STAMP_SIZE = 14;
const PREVIEW_MIN_W = 200;

const sDefinition = styles({
  stamp: { font: 'ui', fontWeight: '700', color: 'white', fontVariant: ['tabular-nums'] },
  chapter: { font: 'ui', fontWeight: '600', color: 'white' },
  frame: { absolute: true, start: 0, z: 6, align: 'center', pointerEvents: 'none' },
});

function previewCentre(centre: number, trackWidth: number, half: number): number {
  if (trackWidth <= 0) {
    return 0;
  }
  if (half * 2 >= trackWidth) {
    return centre;
  }
  return Math.max(half, Math.min(trackWidth - half, centre));
}

interface SeekPreviewProps {
  /** The second to preview; null draws nothing. */
  sec: number | null;
  name?: string | null;
  centre: number;
  trackWidth: number;
  tileAt: (sec: number) => StoryboardTile | null;
  scale: number;
}

/** What the seek bar shows above the point it previews: the storyboard frame,
 *  the chapter's name and the time. */
export function SeekPreview(props: Readonly<SeekPreviewProps>) {
  const { sec, name, centre, trackWidth, tileAt, scale } = props;
  const s = useStyles(sDefinition);
  const px = scaler(scale);
  if (sec == null) {
    return null;
  }

  const tile = tileAt(sec);
  const width = tile?.width ?? px(PREVIEW_MIN_W);
  const shift = previewCentre(centre, trackWidth, width / 2) - width / 2;
  return (
    <Box
      bottom={px(36)}
      w={width}
      gap={px(8)}
      style={[s.frame, { transform: [{ translateX: shift }] }]}
    >
      {tile ? <StoryboardThumb tile={tile} /> : null}
      <Caption sec={sec} name={name} scale={scale} />
    </Box>
  );
}

function Caption({
  sec,
  name,
  scale,
}: Readonly<{ sec: number; name?: string | null; scale: number }>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const px = scaler(scale);
  const size = sharedStyle(`seek:stamp:${scale}`, { fontSize: px(STAMP_SIZE) }, scope);
  return (
    <Box radius="sm" bg="black/80" px={px(12)} py={px(4)} align="center" maxW="100%">
      {name ? (
        <Text lines={1} style={[s.chapter, size]}>
          {name}
        </Text>
      ) : null}
      <Text style={[s.stamp, size]}>{formatTimecode(sec)}</Text>
    </Box>
  );
}
