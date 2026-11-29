import { posterColors, synopsisLead } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Row, styles, Text, useBreakpoint, useStyles } from '@kromatv/ui/kit';
import {
  entryBackdrop,
  entryFacts,
  entryId,
  entryMetadata,
  entryTitle,
  type HomeEntry,
} from '#web/features/catalog/home/entries';
import { EntryActions } from '#web/features/catalog/home/entry-actions.component';
import { SpotlightBand } from '#web/features/catalog/home/spotlight-band.component';
import { useAuth } from '#web/shared/lib/auth';
import { Image } from '#web/shared/ui';

const BACKDROP_W = 1280;
const SYNOPSIS_BUDGET = 220;
const SIDE_BY_SIDE = new Set(['lg', 'tv']);

const sDefinition = styles({
  layout: {
    row: { base: false, lg: true },
    align: { base: 'stretch', lg: 'center' },
    gap: { base: 24, lg: 56 },
  },
  copy: { basis: { base: 'auto', lg: '38%' }, shrink: 0, maxW: { base: '100%', lg: 520 } },
  still: {
    grow: { base: 0, lg: 1 },
    basis: { base: 'auto', lg: 0 },
    aspect: 16 / 9,
    radius: 'xl',
    overflow: 'hidden',
    borderWidth: 1,
    border: 'border',
    shadow: 'pop',
  },
});

function SpotlightFacts({ entry }: Readonly<{ entry: HomeEntry }>) {
  const t = useT();
  const rating = entryMetadata(entry)?.rating;

  return (
    <Row wrap gap={12} mb={14}>
      {rating ? <Text variant="meta" color="accentText">{`${rating.toFixed(1)}★`}</Text> : null}
      <Text variant="meta" color="textMuted">
        {entryFacts(t, entry).join(' · ')}
      </Text>
    </Row>
  );
}

interface SpotlightCopyProps {
  entry: HomeEntry;
  title: string;
  note: string | null;
}

function SpotlightCopy({ entry, title, note }: Readonly<SpotlightCopyProps>) {
  const s = useStyles(sDefinition);
  const synopsis = synopsisLead(entryMetadata(entry)?.overview, SYNOPSIS_BUDGET);

  return (
    <Box style={s.copy}>
      <Row wrap gap={10} mb={12}>
        <Text variant="overline" color="accentText">
          {title}
        </Text>
        {note ? (
          <Text variant="overline" color="textMuted">
            {note}
          </Text>
        ) : null}
      </Row>
      <h2>
        <Text variant="h1" lines={2} mb={12}>
          {entryTitle(entry)}
        </Text>
      </h2>
      <SpotlightFacts entry={entry} />
      {synopsis ? (
        <Text variant="body" lines={4} mb={22} color="text/82">
          {synopsis}
        </Text>
      ) : null}
      <EntryActions entry={entry} />
    </Box>
  );
}

export interface SpotlightTitleProps {
  entry: HomeEntry;
  title: string;
  note: string | null;
}

/** One title across the page: what it is and the ways into it on the band's
 * plain ground, its still framed beside them rather than under them. */
export function SpotlightTitle({ entry, title, note }: Readonly<SpotlightTitleProps>) {
  const s = useStyles(sDefinition);
  const { client } = useAuth();
  const beside = SIDE_BY_SIDE.has(useBreakpoint());
  const art = entryBackdrop(client, entry, BACKDROP_W);
  const fallback = `linear-gradient(158deg, ${posterColors(entryId(entry)).join(', ')})`;
  const still = (
    <Box style={s.still}>
      <Image src={art} background={fallback} fit="cover" position="center 22%" fill />
    </Box>
  );

  return (
    <SpotlightBand label={title} art={art} fallback={fallback} contentStyle={s.layout}>
      {beside ? null : still}
      <SpotlightCopy entry={entry} title={title} note={note} />
      {beside ? still : null}
    </SpotlightBand>
  );
}
