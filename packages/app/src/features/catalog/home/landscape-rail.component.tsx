import { posterColors } from '@kromatv/core';
import {
  Box,
  Focusable,
  FocusRing,
  Img,
  motion,
  Progress,
  RING_ROOM,
  Skeleton,
  styles,
  Text,
  tintGradient,
  typeSpec,
  useHover,
  useStyles,
  VirtualRail,
} from '@kromatv/ui/kit';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import type { ReactElement, ReactNode } from 'react';
import {
  type AppPlatform,
  type HeldTitle,
  type PlayTarget,
  type TitleTarget,
  useAppPlatform,
} from '#app/shared/platform/app-platform';
import { railFrame } from './rail-frame';

const GAP = 12;
const TITLE_GAP = 6;
const LINE = Math.round(typeSpec.meta.size * typeSpec.meta.ratio);

/** A landscape tile: `progress` is 0..1; `over` is laid on the art and places
 *  itself there; `target` links it to a title, `play` to the player, and `held`
 *  is what its long press offers quick actions on. */
export interface LandscapeTile {
  key: string;
  title: string;
  detail?: string | null;
  art: string | null;
  progress?: number | null;
  over?: ReactNode;
  onPress: () => void;
  target?: TitleTarget;
  play?: PlayTarget;
  held: HeldTitle;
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
        {tile.over}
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

function linkOf(
  { target, play }: LandscapeTile,
  { TitleLink, PlayLink }: AppPlatform,
  face: ReactNode,
): ReactElement | null {
  if (target) {
    return <TitleLink {...target}>{face}</TitleLink>;
  }
  if (play) {
    return <PlayLink {...play}>{face}</PlayLink>;
  }
  return null;
}

function LandscapeCard({ tile, height }: Readonly<{ tile: LandscapeTile; height: number }>) {
  const s = useStyles(sDefinition);
  const platform = useAppPlatform();
  const { hovered, hoverProps } = useHover();
  const face = <LandscapeFace tile={tile} hovered={hovered} />;
  const link = linkOf(tile, platform, face);
  const { TitleMenu } = platform;

  return (
    <Box w="100%" h={height} {...hoverProps}>
      <TitleMenu title={tile.held}>
        {(onLongPress) => (
          <Focusable
            label={tile.title}
            onPress={tile.onPress}
            onLongPress={onLongPress}
            style={s.hit}
            asChild={link !== null}
          >
            {link ?? face}
          </Focusable>
        )}
      </TitleMenu>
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
          renderItem={(tile) => <LandscapeCard tile={tile} height={tileHeight} />}
        />
      )}
    </PageGutters>
  );
}

const SKELETON_SLOTS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

/** A landscape rail's tiles while they are on their way. */
export function LandscapeSkeleton() {
  const { PageGutters } = useAppPlatform();
  const width = landscapeWidth(usePageWidth());

  return (
    <PageGutters>
      {(gutters) => (
        <Box row gap={GAP} overflow="hidden" py={RING_ROOM} style={gutters} aria-hidden>
          {SKELETON_SLOTS.map((slot) => (
            <Box key={slot} w={width}>
              <Skeleton shape="still" w="100%" radius="sm" />
              <Skeleton h={LINE} w="75%" mt={TITLE_GAP} />
              <Skeleton h={LINE} w="33%" bg="tint/4" />
            </Box>
          ))}
        </Box>
      )}
    </PageGutters>
  );
}
