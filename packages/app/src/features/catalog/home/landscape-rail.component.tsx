import { posterColors } from '@kromatv/core';
import {
  Box,
  Focusable,
  FocusRing,
  Img,
  motion,
  Progress,
  styles,
  Text,
  tintGradient,
  typeSpec,
  useHover,
  useStyles,
  VirtualRail,
} from '@kromatv/ui/kit';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { type TitleTarget, useAppPlatform } from '#app/shared/platform/app-platform';
import { railFrame } from './rail-frame';

const GAP = 12;
const TITLE_GAP = 6;
const LINE = Math.round(typeSpec.meta.size * typeSpec.meta.ratio);

/** A landscape tile: `progress` is 0..1 over the art; a `target` makes it a link to that title. */
export interface LandscapeTile {
  key: string;
  title: string;
  detail?: string | null;
  art: string | null;
  progress?: number | null;
  onPress: () => void;
  target?: TitleTarget;
}

/** How wide a landscape tile, and the art it asks for, is drawn in a page `pageWidth` wide. */
export function landscapeWidth(pageWidth: number): number {
  return Math.min(300, pageWidth * 0.55);
}

const sDefinition = styles({
  hit: { w: '100%' },
  art: {
    aspect: 16 / 9,
    radius: 'sm',
    overflow: 'hidden',
    transitionProperty: 'transform',
    transitionDuration: `${motion.duration.base}ms`,
  },
  lifted: { transform: [{ translateY: motion.focusLift }] },
  progress: { absolute: true, start: 6, end: 6, bottom: 6 },
});

function LandscapeFace({ tile, hovered }: Readonly<{ tile: LandscapeTile; hovered: boolean }>) {
  const s = useStyles(sDefinition);

  return (
    <Box>
      <FocusRing lit={hovered} style={[s.art, hovered ? s.lifted : null]}>
        <Img src={tile.art} background={tintGradient(posterColors(tile.key))} fill />
        {tile.progress == null ? null : (
          <Box style={s.progress}>
            <Progress value={tile.progress} thickness={3} label={tile.title} />
          </Box>
        )}
      </FocusRing>
      <Text variant="meta" lines={1} mt={TITLE_GAP}>
        {tile.title}
      </Text>
      {tile.detail ? (
        <Text variant="meta" color="textMuted" lines={1}>
          {tile.detail}
        </Text>
      ) : null}
    </Box>
  );
}

function LandscapeCard({ tile }: Readonly<{ tile: LandscapeTile }>) {
  const s = useStyles(sDefinition);
  const { TitleLink } = useAppPlatform();
  const { hovered, hoverProps } = useHover();
  const face = <LandscapeFace tile={tile} hovered={hovered} />;

  return (
    <Box w="100%" {...hoverProps}>
      <Focusable
        label={tile.title}
        onPress={tile.onPress}
        style={s.hit}
        asChild={tile.target !== undefined}
      >
        {tile.target ? <TitleLink {...tile.target}>{face}</TitleLink> : face}
      </Focusable>
    </Box>
  );
}

/** A rail of 16:9 tiles sized to the page, each with its title under the art. */
export function LandscapeRail({ tiles }: Readonly<{ tiles: readonly LandscapeTile[] }>) {
  const { PageGutters } = useAppPlatform();
  const width = landscapeWidth(usePageWidth());
  const tileHeight = Math.ceil((width * 9) / 16) + TITLE_GAP + LINE * 2;

  return (
    <PageGutters>
      {(gutters) => (
        <VirtualRail
          data={tiles}
          itemWidth={width + GAP}
          gap={GAP}
          {...railFrame(tileHeight, gutters)}
          renderItem={(tile) => <LandscapeCard tile={tile} />}
        />
      )}
    </PageGutters>
  );
}
