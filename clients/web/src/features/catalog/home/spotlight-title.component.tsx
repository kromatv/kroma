import {
  entryBackdrop,
  entryId,
  entryMetadata,
  entryTitle,
  type HomeEntry,
  posterColors,
  synopsisLead,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Row, shade, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { StyleProp, ViewStyle } from 'react-native';
import { entryFacts, entryLogo } from '#web/features/catalog/home/entries';
import { EntryActions } from '#web/features/catalog/home/entry-actions.component';
import {
  SpotlightBand,
  useSpotlightBeside,
  useSpotlightInset,
} from '#web/features/catalog/home/spotlight-band.component';
import { useAuth } from '#web/shared/lib/providers/auth';
import { Image } from '#web/shared/ui';

const BACKDROP_W = 1280;
const LOGO_W = 500;
const SYNOPSIS_BUDGET = 220;

const sDefinition = styles({
  stacked: { gap: 24 },
  beside: { row: true, align: 'center', gap: 56 },
  copyBeside: { basis: '38%', shrink: 0, minW: 340, maxW: 520 },
  stillBeside: { grow: 1, basis: 0 },
  still: {
    aspect: 16 / 9,
    radius: 'xl',
    overflow: 'hidden',
    borderWidth: 1,
    border: 'border',
    shadow: 'pop',
  },
  shadeUnderLogo: {
    backgroundImage: `linear-gradient(0deg, ${shade(0.62)} 0%, ${shade(0.22)} 32%, transparent 56%)`,
  },
  logo: {
    position: 'absolute',
    start: '5%',
    bottom: '7%',
    width: '44%',
    height: '30%',
    filter: `drop-shadow(0 2px 14px ${shade(0.55)})`,
  },
});

interface SpotlightStillProps {
  entry: HomeEntry;
  fallback: string;
  style: StyleProp<ViewStyle>;
}

function SpotlightStill({ entry, fallback, style }: Readonly<SpotlightStillProps>) {
  const s = useStyles(sDefinition);
  const { client } = useAuth();
  const logo = entryLogo(client, entry, LOGO_W);

  return (
    <Box style={[s.still, style]}>
      <Image
        src={entryBackdrop(client, entry, BACKDROP_W)}
        background={fallback}
        fit="cover"
        position="center 22%"
        fill
      />
      {logo ? (
        <>
          <Box fill pointerEvents="none" style={s.shadeUnderLogo} />
          <Image src={logo} fit="contain" position="left bottom" style={s.logo} />
        </>
      ) : null}
    </Box>
  );
}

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
  style: StyleProp<ViewStyle>;
}

function SpotlightOverline({ title, note }: Readonly<{ title: string; note: string | null }>) {
  const lead = useSpotlightInset() && note;

  return (
    <Row wrap gap={10} mb={12}>
      <Text variant="overline" color="accentText">
        {lead || title}
      </Text>
      {note && !lead ? (
        <Text variant="overline" color="textMuted">
          {note}
        </Text>
      ) : null}
    </Row>
  );
}

function SpotlightCopy({ entry, title, note, style }: Readonly<SpotlightCopyProps>) {
  const inset = useSpotlightInset();
  const synopsis = synopsisLead(entryMetadata(entry)?.overview, SYNOPSIS_BUDGET);

  return (
    <Box style={style}>
      <SpotlightOverline title={title} note={note} />
      <h2>
        <Text variant="h1" lines={2} mb={12}>
          {entryTitle(entry)}
        </Text>
      </h2>
      <SpotlightFacts entry={entry} />
      {synopsis ? (
        <Text variant="body" lines={inset ? 2 : 4} mb={22} color="text/82">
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
  const beside = useSpotlightBeside();
  const art = entryBackdrop(client, entry, BACKDROP_W);
  const fallback = `linear-gradient(158deg, ${posterColors(entryId(entry)).join(', ')})`;
  const still = (
    <SpotlightStill entry={entry} fallback={fallback} style={beside ? s.stillBeside : null} />
  );

  return (
    <SpotlightBand
      label={title}
      art={art}
      fallback={fallback}
      contentStyle={beside ? s.beside : s.stacked}
    >
      {beside ? null : still}
      <SpotlightCopy entry={entry} title={title} note={note} style={beside ? s.copyBeside : null} />
      {beside ? still : null}
    </SpotlightBand>
  );
}
