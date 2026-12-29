import { sizedImageUrl } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ArtScrim, Box, Img, motion, Progress, rhythm, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ART_FADE } from '#web/shared/ui/posters/poster-tile.component';

const RAIL_TILE = rhythm.cardWidth;

interface CaptionProps {
  title: string;
  genre?: string;
}

export interface PosterArtProps extends CaptionProps {
  poster?: string | null;
  progress?: number | null;
  width?: number;
  caption?: boolean;
}

function Caption({ title, genre, revealed }: Readonly<CaptionProps & { revealed: boolean }>) {
  const opacity = revealed ? 1 : 0;
  return (
    <>
      <Box fill pointerEvents="none" opacity={opacity} style={ART_FADE}>
        <ArtScrim variant="deep" radius="xl" />
      </Box>
      <Box
        absolute
        start={14}
        end={14}
        bottom={14}
        align="flex-start"
        opacity={opacity}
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
  );
}

function WatchedPart({ percent }: Readonly<{ percent: number }>) {
  const t = useT();
  return (
    <Box absolute start={0} end={0} bottom={0}>
      <Progress
        value={percent / 100}
        thickness={5}
        trackColor="white/20"
        rounded={false}
        label={t('content.progressWatched', { percent: Math.round(percent) })}
      />
    </Box>
  );
}

/** A title's artwork. The caption shows while the tile is engaged, and for good
 *  when there is no artwork to hide. */
export function PosterArt({
  title,
  genre,
  poster,
  progress,
  width = RAIL_TILE,
  caption = true,
  engaged,
}: Readonly<PosterArtProps & { engaged: boolean }>) {
  const [broken, setBroken] = useState(false);
  const revealed = engaged || broken || !poster;
  return (
    <>
      <Img
        src={poster ? sizedImageUrl(poster, width) : null}
        alt={title}
        fit="cover"
        radius="xl"
        fill
        duration={motion.duration.base}
        onError={() => setBroken(true)}
      />
      {caption ? <Caption title={title} genre={genre} revealed={revealed} /> : null}
      {typeof progress === 'number' ? <WatchedPart percent={progress} /> : null}
    </>
  );
}
