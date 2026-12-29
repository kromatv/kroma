import { isShaped } from '@kromatv/core';
import { useFlag } from '@kromatv/core/react';
import { lazy, memo } from 'react';
import type { HomeSection } from '#web/features/catalog/home/entries';
import { SectionRow } from '#web/features/catalog/home/section-row.component';
import { Spotlight } from '#web/features/catalog/home/spotlight.component';
import { useSectionsInSteps } from '#web/features/catalog/home/use-sections-in-steps.hook';
import { useHomeSections } from '#web/shared/lib/catalog/home-sections.hook';
import { RailSkeleton } from '#web/shared/ui';
import { SectionHeading } from '#web/shared/ui/page/section-heading.component';

/** The two rails held while the server's sections are on their way. */
export function SectionsSkeleton() {
  return (
    <>
      <RailSkeleton />
      <RailSkeleton />
    </>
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
const KeptShape = lazy(async () => {
  const { ShapedSectionView } = await import('./shaped-section.component');
  return { default: memo(ShapedSectionView) };
});

/** Every section the server sent but the hero, in its order. */
export function HomeSections() {
  const shaped = useFlag('newLayouts');
  const under = useHomeSections().filter(({ layout }) => layout !== 'hero');
  const { frame, drawn, minHeight } = useSectionsInSteps(under.length);
  return (
    <div ref={frame} style={{ minHeight }}>
      {under.slice(0, drawn).map((section) => {
        const View = shaped && isShaped(section.layout) ? KeptShape : KeptSection;
        return <View key={section.id} section={section} />;
      })}
    </div>
  );
}
