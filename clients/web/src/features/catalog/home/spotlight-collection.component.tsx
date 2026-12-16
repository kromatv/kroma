import { posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import {
  entryBackdrop,
  entryId,
  type HomeEntry,
  type HomeSection,
} from '#web/features/catalog/home/entries';
import {
  SpotlightBand,
  useSpotlightInset,
} from '#web/features/catalog/home/spotlight-band.component';
import { WideRail } from '#web/features/catalog/home/wide-rail.component';
import { useAuth } from '#web/shared/lib/providers/auth';

const BACKDROP_W = 1280;

const sDefinition = styles({
  layout: {
    row: { base: false, lg: true },
    align: { base: 'stretch', lg: 'center' },
    gap: { base: 12, lg: 48 },
  },
  copy: { basis: { base: 'auto', lg: '30%' }, shrink: 0, maxW: { base: '100%', lg: 420 } },
  rail: {
    grow: { base: 0, lg: 1 },
    basis: { base: 'auto', lg: 0 },
    minW: 0,
    marginEnd: 'calc(var(--gutter-web) * -1)',
  },
  railInset: { me: { base: -20, lg: -40 } },
});

function CollectionCopy({ section }: Readonly<{ section: HomeSection }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const inset = useSpotlightInset();
  const count = section.items.length;

  return (
    <Box style={s.copy}>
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
  const fallback = `linear-gradient(158deg, ${posterColors(entryId(lead)).join(', ')})`;

  return (
    <SpotlightBand
      label={section.title}
      art={entryBackdrop(client, lead, BACKDROP_W)}
      fallback={fallback}
      contentStyle={s.layout}
    >
      <CollectionCopy section={section} />
      <Box style={[s.rail, inset && s.railInset]}>
        <WideRail section={section} />
      </Box>
    </SpotlightBand>
  );
}
