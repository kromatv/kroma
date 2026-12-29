import { posterWidth, RankedRail, SectionShape, WideRail } from '@kromatv/app';
import { isShaped } from '@kromatv/core';
import { Box } from '@kromatv/ui/kit';
import { MediaRail, sectionCard } from '#mobile/components/cards';
import { SectionTitle } from '#mobile/components/ui';
import type { HomeRow } from '#mobile/lib/home-sections';
import { useClient } from '#mobile/lib/session';
import { SpotlightCard } from './spotlight-card.component';
import { usePageWidth } from '#mobile/lib/layout';

function PosterRail({ row }: Readonly<{ row: HomeRow }>) {
  const client = useClient();
  const cardW = posterWidth(usePageWidth());
  return <MediaRail cards={row.entries.map(({ entry }) => sectionCard(entry, client, cardW))} />;
}

function SectionBody({ row }: Readonly<{ row: HomeRow }>) {
  const [lead] = row.entries;
  if (row.layout === 'wide') {
    return <WideRail entries={row.entries} />;
  }
  if (row.layout === 'ranked') {
    return <RankedRail entries={row.entries} />;
  }
  if (row.layout === 'spotlight') {
    return lead ? <SpotlightCard row={lead} /> : null;
  }
  return <PosterRail row={row} />;
}

function ShapedSection({ row }: Readonly<{ row: HomeRow }>) {
  return (
    <SectionShape
      {...row}
      renderHeading={(line) => <SectionTitle reason={line ?? row.reason}>{row.title}</SectionTitle>}
    >
      <SectionBody row={row} />
    </SectionShape>
  );
}

/** One section of the home, drawn the way its layout asks. */
export function HomeSection({ row }: Readonly<{ row: HomeRow }>) {
  if (isShaped(row.layout)) {
    return <ShapedSection row={row} />;
  }
  return (
    <Box>
      <SectionTitle reason={row.reason}>{row.title}</SectionTitle>
      <SectionBody row={row} />
    </Box>
  );
}
