import { RankedRail, sectionRows, WideRail } from '@kromatv/app';
import { entryId } from '@kromatv/core';
import { SectionPoster } from '#web/features/catalog/cards.component';
import type { HomeSection } from '#web/features/catalog/home/entries';
import { PosterRail } from '#web/shared/ui';

/** The titles of a section of the home, one after the other. */
export function SectionRow({ section }: Readonly<{ section: HomeSection }>) {
  if (section.layout === 'ranked') {
    return <RankedRail entries={sectionRows(section)} />;
  }
  if (section.layout === 'wide') {
    return <WideRail entries={sectionRows(section)} />;
  }
  return (
    <PosterRail
      data={section.items}
      renderItem={(entry) => <SectionPoster key={entryId(entry)} entry={entry} />}
    />
  );
}
