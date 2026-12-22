import {
  entryBackdrop,
  entryId,
  entryMetadata,
  genreLabels,
  type HomeEntry,
  posterColors,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { MediaCard } from '@kromatv/ui/kit';
import { useClient, useNav } from '#tv/shared/navigation/router';

/** The width a suggested title is drawn at. */
export const SUGGESTION_W = 300;

const KIND = { show: 'content.series', movie: 'content.film' } as const;

/** One title the server suggests, under its first genre, opening its page. */
export function SuggestionCard({ entry }: Readonly<{ entry: HomeEntry }>) {
  const t = useT();
  const client = useClient();
  const { go } = useNav();
  const isShow = entry.type === 'show';
  return (
    <MediaCard
      title={isShow ? entry.show.title : entry.item.title}
      overline={genreLabels(t, entryMetadata(entry))[0] ?? t(KIND[entry.type])}
      art={entryBackdrop(client, entry, SUGGESTION_W)}
      tint={posterColors(entryId(entry))}
      onPress={() =>
        isShow ? go('show', { show: entry.show }) : go('movie', { item: entry.item })
      }
    />
  );
}
