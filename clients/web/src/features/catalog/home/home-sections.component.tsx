import { RankedRail, sectionRows, WideRail } from '@kromatv/app';
import { entryId } from '@kromatv/core';
import { useSuspenseQuery } from '@tanstack/react-query';
import { memo } from 'react';
import { SectionPoster } from '#web/features/catalog/cards.component';
import type { HomeSection } from '#web/features/catalog/home/entries';
import { SectionHeading } from '#web/shared/ui/page/section-heading.component';
import { useSectionsInSteps } from '#web/features/catalog/home/use-sections-in-steps.hook';
import { Spotlight } from '#web/features/catalog/home/spotlight.component';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { PosterRail, RailSkeleton } from '#web/shared/ui';

/** The two rails held while the server's sections are on their way. */
export function SectionsSkeleton() {
  return (
    <>
      <RailSkeleton />
      <RailSkeleton />
    </>
  );
}

function SectionRow({ section }: Readonly<{ section: HomeSection }>) {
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

/** One section of the home, drawn the way it asks to be. The hero is not one
 * of these: the page places it itself, above the viewer's own rows. */
export function HomeSectionView({ section }: Readonly<{ section: HomeSection }>) {
  if (section.items.length === 0 || section.layout === 'hero') {
    return null;
  }
  if (section.layout === 'spotlight' || section.layout === 'collection') {
    return <Spotlight section={section} />;
  }
  return (
    <section>
      <SectionHeading title={section.title} reason={section.reason} />
      <SectionRow section={section} />
    </section>
  );
}

const KeptSection = memo(HomeSectionView);

/** Every section the server sent but the hero, in its order. */
export function HomeSections() {
  const { data: sections } = useSuspenseQuery(useWebRuntime().queries.userQueries.home());
  const under = sections.filter(({ layout }) => layout !== 'hero');
  const { frame, drawn, minHeight } = useSectionsInSteps(under.length);
  return (
    <div ref={frame} style={{ minHeight }}>
      {under.slice(0, drawn).map((section) => (
        <KeptSection key={section.id} section={section} />
      ))}
    </div>
  );
}
