import { posterWidth, usePageWidth } from '@kromatv/app';
import type { Reaction } from '@kromatv/client/playback';
import { sizedImageUrl } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  ArtScrim,
  Box,
  Img,
  Progress,
  rhythm,
  type StyleScope,
  sharedStyle,
  styles,
  Text,
  useStyleScope,
  useStyles,
  useThemeVersion,
  VirtualRail,
} from '@kromatv/ui/kit';
import { type ReactElement, type ReactNode, useState } from 'react';
import type { PosterAction } from '#web/shared/ui/posters/poster-action-bar.component';
import { ART_FADE, PosterTile } from '#web/shared/ui/posters/poster-tile.component';

export interface PosterProps {
  title: string;
  genre?: string;
  colors?: [string, string];
  poster?: string | null;
  progress?: number | null;
  watched?: boolean | null;
  onToggleWatched?: () => void;
  inList?: boolean | null;
  onToggleList?: () => void;
  reaction?: Reaction | null;
  onReact?: (next: Reaction | null) => void;
  width?: number;
  caption?: boolean;
  children?: ReactNode;
  asChild?: boolean;
}

const RAIL_TILE = rhythm.cardWidth;
const RAIL_GAP = rhythm.rowGap;
const RAIL_PAD = 12;

const railDefinition = styles({ content: { py: RAIL_PAD } });

const railHeight = (height: number, scope: StyleScope) =>
  sharedStyle(`poster-rail:${height}`, { height }, scope);

export interface PosterRailProps<T> {
  data: readonly T[];
  renderItem: (item: T, index: number) => ReactElement;
  extraHeight?: number;
  onEndReached?: () => void;
}

export function PosterRail<T>({
  data,
  renderItem,
  extraHeight = 0,
  onEndReached,
}: Readonly<PosterRailProps<T>>) {
  const scope = useStyleScope();
  useThemeVersion();

  const rail = useStyles(railDefinition);
  const tile = posterWidth(usePageWidth());

  return (
    <VirtualRail
      data={data}
      itemWidth={tile + RAIL_GAP}
      gap={RAIL_GAP}
      style={railHeight(Math.round(tile * 1.5) + extraHeight + RAIL_PAD * 2, scope)}
      contentStyle={rail.content}
      onEndReached={onEndReached}
      renderItem={(item, index) => (
        <Box w="100%" maxW={tile} self="center">
          {renderItem(item, index)}
        </Box>
      )}
    />
  );
}

type TileToggles = Pick<PosterProps, 'inList' | 'onToggleList' | 'watched' | 'onToggleWatched'>;

function tileActions(
  t: Translate,
  { inList, onToggleList, watched, onToggleWatched }: Readonly<TileToggles>,
): PosterAction[] {
  const actions: PosterAction[] = [];
  if (inList != null && onToggleList) {
    actions.push({
      key: 'list',
      icon: inList ? 'bookmark-filled' : 'bookmark',
      label: t(inList ? 'content.removeFromList' : 'content.addToList'),
      active: inList,
      onSelect: onToggleList,
    });
  }
  if (watched != null && onToggleWatched) {
    actions.push({
      key: 'watched',
      icon: 'eye',
      label: t(watched ? 'content.markUnwatched' : 'content.markWatched'),
      active: watched,
      onSelect: onToggleWatched,
    });
  }
  return actions;
}

export function Poster({
  title,
  genre,
  colors = ['#3A2E5C', '#0E1430'],
  poster = null,
  progress = null,
  width,
  caption = true,
  asChild,
  children,
  reaction,
  onReact,
  ...toggles
}: Readonly<PosterProps>) {
  const t = useT();
  const [imgOk, setImgOk] = useState(true);
  const showImg = Boolean(poster) && imgOk;

  return (
    <PosterTile
      label={title}
      asChild={asChild}
      width={width}
      background={`linear-gradient(158deg, ${colors[0]} 0%, ${colors[1]} 70%)`}
      watched={toggles.watched === true}
      actions={tileActions(t, toggles)}
      reaction={reaction}
      onReact={onReact}
      art={(engaged) => {
        const revealed = !showImg || engaged;
        return (
          <>
            <Img
              src={poster ? sizedImageUrl(poster, width ?? RAIL_TILE) : null}
              alt={title}
              fit="cover"
              radius="xl"
              fill
              onError={() => setImgOk(false)}
            />
            {caption ? (
              <>
                <Box fill pointerEvents="none" opacity={revealed ? 1 : 0} style={ART_FADE}>
                  <ArtScrim variant="deep" radius="xl" />
                </Box>
                <Box
                  absolute
                  start={14}
                  end={14}
                  bottom={14}
                  align="flex-start"
                  opacity={revealed ? 1 : 0}
                  style={ART_FADE}
                >
                  {genre ? (
                    <Text variant="overline" color="white/60" mb={4}>
                      {genre}
                    </Text>
                  ) : null}
                  <Text variant="title" color="white">
                    {title}
                  </Text>
                </Box>
              </>
            ) : null}
            {progress != null ? (
              <Box absolute start={0} end={0} bottom={0}>
                <Progress
                  value={progress / 100}
                  thickness={5}
                  trackColor="white/20"
                  rounded={false}
                  label={t('content.progressWatched', { percent: Math.round(progress) })}
                />
              </Box>
            ) : null}
          </>
        );
      }}
    >
      {children}
    </PosterTile>
  );
}
