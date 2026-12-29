import { SectionShape, sectionRows } from '@kromatv/app';
import type { HomeSection } from '#web/features/catalog/home/entries';
import { SectionRow } from '#web/features/catalog/home/section-row.component';
import { SectionHeading } from '#web/shared/ui/page/section-heading.component';

/** One section of the new home, in the shape its layout names. */
export function ShapedSectionView({ section }: Readonly<{ section: HomeSection }>) {
  return (
    <section aria-label={section.title}>
      <SectionShape
        layout={section.layout}
        title={section.title}
        reason={section.reason ?? null}
        lead={section.lead ?? null}
        entries={sectionRows(section)}
        renderHeading={(line) => (
          <SectionHeading title={section.title} reason={line ?? section.reason} />
        )}
      >
        <SectionRow section={section} />
      </SectionShape>
    </section>
  );
}
