import { sectionRows, WideRail } from '@kromatv/app';
import { entryBackdrop, entryId, type HomeEntry, posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { StyleProp, ViewStyle } from 'react-native';
import type { HomeSection } from '#web/features/catalog/home/entries';
import {
  SpotlightBand,
  useSpotlightBeside,
  useSpotlightInset,
} from '#web/features/catalog/home/spotlight-band.component';
import { useAuth } from '#web/shared/lib/providers/auth';

const BACKDROP_W = 1280;

const sDefinition = styles({
  stacked: { gap: 12 },
  beside: { row: true, align: 'center', gap: 48 },
  copyBeside: { basis: '30%', shrink: 0, minW: 260, maxW: 420 },
  rail: { minW: 0, marginEnd: 'calc(var(--gutter-web) * -1)' },
  railBeside: { grow: 1, basis: 0 },
  railInset: { me: { base: -20, lg: -40 } },
});

function CollectionCopy({
  section,
  style,
}: Readonly<{ section: HomeSection; style: StyleProp<ViewStyle> }>) {
  const t = useT();
  const inset = useSpotlightInset();
  const count = section.items.length;

  return (
    <Box style={style}>
      <Text variant="overline" color="accentText" mb={12}>
        {inset ? t('content.collectionOf', { count }) : t('content.spotlightCollection')}
      </Text>
      <h2>
        <Text variant="h1" lines={3} mb={12}>
          {section.title}
        </Text>
      </h2>
      {section.reason ? (
        <Text variant="body" lines={4} color="text/82">
          {section.reason}
        </Text>
      ) : null}
    </Box>
  );
}

/** Several titles across the page under one name: the name and what ties them
 * on the band's plain ground, the titles in a row beside it. */
export function SpotlightCollection({
  section,
  lead,
}: Readonly<{ section: HomeSection; lead: HomeEntry }>) {
  const s = useStyles(sDefinition);
  const { client } = useAuth();
  const inset = useSpotlightInset();
  const beside = useSpotlightBeside();
  const fallback = `linear-gradient(158deg, ${posterColors(entryId(lead)).join(', ')})`;

  return (
    <SpotlightBand
      label={section.title}
      art={entryBackdrop(client, lead, BACKDROP_W)}
      fallback={fallback}
      contentStyle={beside ? s.beside : s.stacked}
    >
      <CollectionCopy section={section} style={beside ? s.copyBeside : null} />
      <Box style={[s.rail, beside && s.railBeside, inset && s.railInset]}>
        <WideRail entries={sectionRows(section)} />
      </Box>
    </SpotlightBand>
  );
}
