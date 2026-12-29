import {
  ageRatingOf,
  entryMetadata,
  entryMetaLine,
  type HomeEntry,
  qualityBadgeForVideo,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { TitleFacts } from '#tv/features/catalog/detail/title-facts.component';

const FACT_GAP = 12;

const qualityOf = (entry: HomeEntry) =>
  qualityBadgeForVideo(entry.type === 'show' ? entry.show.video : entry.item.video);

/** What a title is, on one line: its mark, who it is for, when, how long, its genres, how sharp. */
export function EntryLine({ entry }: Readonly<{ entry: HomeEntry }>) {
  const t = useT();
  const metadata = entryMetadata(entry);

  return (
    <TitleFacts
      rating={metadata?.rating}
      ageRating={ageRatingOf(metadata)}
      meta={entryMetaLine(t, entry)}
      badge={qualityOf(entry)}
      gap={FACT_GAP}
    />
  );
}
