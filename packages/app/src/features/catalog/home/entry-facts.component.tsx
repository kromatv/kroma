import {
  ageRatingOf,
  entryMetadata,
  entryMetaLine,
  entryScore,
  type HomeEntry,
  qualityBadgeForVideo,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { AgeRating, Badge, Box, qualityTone, styles, Text } from '@kromatv/ui/kit';

const s = styles({
  facts: { row: true, wrap: true, align: 'center', columnGap: 10, rowGap: 4 },
});

const qualityOf = (entry: HomeEntry) =>
  qualityBadgeForVideo(entry.type === 'show' ? entry.show.video : entry.item.video);

/** What a title is, in a line over its picture: its mark, who it is for, when, how long, its genres, how sharp. */
export function EntryFacts({ entry }: Readonly<{ entry: HomeEntry }>) {
  const t = useT();
  const score = entryScore(entry);
  const badge = qualityOf(entry);

  return (
    <Box style={s.facts}>
      {score ? (
        <Text variant="label" color="accentText" onArt>
          {score}
        </Text>
      ) : null}
      <AgeRating rating={ageRatingOf(entryMetadata(entry))} tone="art" />
      <Text variant="label" color="white/85" onArt>
        {entryMetaLine(t, entry)}
      </Text>
      {badge ? <Badge tone={qualityTone(badge)}>{badge}</Badge> : null}
    </Box>
  );
}
