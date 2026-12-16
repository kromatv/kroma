import {
  ageRatingOf,
  entryMetadata,
  entryMetaLine,
  entryTitle,
  type HomeEntry,
  qualityBadgeForVideo,
  synopsisLead,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { AgeRating, Badge, Box, qualityTone, styles, Text, useStyles } from '@kromatv/ui/kit';
import { CinematicActions } from './cinematic-actions.component';

const SYNOPSIS_BUDGET = 240;

const sDefinition = styles({
  copy: { maxW: 640 },
  facts: { row: true, wrap: true, align: 'center', gap: 12, mb: 14 },
  synopsis: { maxW: 560, mb: 22 },
});

const qualityOf = (entry: HomeEntry) =>
  qualityBadgeForVideo(entry.type === 'show' ? entry.show.video : entry.item.video);

function CinematicFacts({ entry }: Readonly<{ entry: HomeEntry }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const rating = entryMetadata(entry)?.rating;
  const meta = entryMetaLine(t, entry);
  const badge = qualityOf(entry);

  return (
    <Box style={s.facts}>
      {rating ? <Text variant="meta" color="accent">{`${rating.toFixed(1)}★`}</Text> : null}
      <AgeRating rating={ageRatingOf(entryMetadata(entry))} />
      {meta ? (
        <Text variant="meta" color="textMuted">
          {meta}
        </Text>
      ) : null}
      {badge ? <Badge tone={qualityTone(badge)}>{badge}</Badge> : null}
    </Box>
  );
}

interface CopyProps {
  entry: HomeEntry;
  note: string | undefined;
  progress: number | null;
  position: string;
}

/** The title in view: its note, name, facts, synopsis and the ways into it. */
export function CinematicCopy({ entry, note, progress, position }: Readonly<CopyProps>) {
  const s = useStyles(sDefinition);
  const synopsis = synopsisLead(entryMetadata(entry)?.overview, SYNOPSIS_BUDGET);

  return (
    <Box style={s.copy} accessibilityLabel={position} aria-roledescription="slide">
      {note ? (
        <Text variant="overline" color="accent" mb={12}>
          {note}
        </Text>
      ) : null}
      <Text variant="hero" accessibilityRole="header" lines={2} mb={14}>
        {entryTitle(entry)}
      </Text>
      <CinematicFacts entry={entry} />
      {synopsis ? (
        <Text variant="body" color="text/82" lines={3} style={s.synopsis}>
          {synopsis}
        </Text>
      ) : null}
      <CinematicActions entry={entry} progress={progress} />
    </Box>
  );
}
