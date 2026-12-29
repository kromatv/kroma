import { AlikeTitles, CastFaces, SameHand, FileFacts, TitleStory } from '@kromatv/app';
import type { MediaItem } from '@kromatv/client/media';
import { directorsOf } from '@kromatv/core';
import { Box, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { GenreChips } from '#mobile/components/detail.component';
import { useGutters } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

type FilmBodyProps = Readonly<{
  media: MediaItem;
  similar: readonly MediaItem[];
  actions: ReactNode;
}>;

const s = styles({ actions: { pt: spacing.md, maxW: 640 } });

/** What stands under a film's picture: what plays it, its story, who made it, its file in words,
 *  then what is like it. */
export function FilmBody({ media, similar, actions }: FilmBodyProps) {
  const gutters = useGutters();
  const { metadata } = media;
  const [director] = directorsOf(metadata?.crew);
  return (
    <>
      <Box style={[s.actions, gutters.style]}>{actions}</Box>
      <TitleStory tagline={metadata?.tagline} overview={metadata?.overview}>
        <GenreChips meta={metadata} />
      </TitleStory>
      <CastFaces cast={metadata?.cast} crew={metadata?.crew} />
      {director ? <SameHand director={director} except={media.id} /> : null}
      <FileFacts item={media} />
      <AlikeTitles entries={similar.map((item) => ({ type: 'movie', item }))} />
    </>
  );
}
