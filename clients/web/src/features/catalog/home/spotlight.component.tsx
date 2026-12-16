import { entryId } from '@kromatv/core';
import type { HomeSection } from '#web/features/catalog/home/entries';
import { SpotlightCollection } from '#web/features/catalog/home/spotlight-collection.component';
import { SpotlightTitle } from '#web/features/catalog/home/spotlight-title.component';

/** A section given the width of the page, in the style its layout asks for:
 * one title with why it was picked, or a collection under its own name. */
export function Spotlight({ section }: Readonly<{ section: HomeSection }>) {
  const [lead] = section.items;
  if (!lead) {
    return null;
  }
  if (section.layout === 'collection') {
    return <SpotlightCollection section={section} lead={lead} />;
  }
  const note = section.notes[entryId(lead)] ?? section.reason ?? null;
  return <SpotlightTitle entry={lead} title={section.title} note={note} />;
}
