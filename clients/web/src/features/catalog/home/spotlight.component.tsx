import { entryId, type HomeSection } from '#web/features/catalog/home/entries';
import { SpotlightCollection } from '#web/features/catalog/home/spotlight-collection.component';
import { SpotlightTitle } from '#web/features/catalog/home/spotlight-title.component';

const COLLECTION_FROM = 3;

/** A section given the width of the page, in the style its titles call for:
 * one title with why it was picked, or a collection once there are several. */
export function Spotlight({ section }: Readonly<{ section: HomeSection }>) {
  const [lead] = section.items;
  if (!lead) {
    return null;
  }
  if (section.items.length >= COLLECTION_FROM) {
    return <SpotlightCollection section={section} lead={lead} />;
  }
  const note = section.notes[entryId(lead)] ?? section.reason ?? null;
  return <SpotlightTitle entry={lead} title={section.title} note={note} />;
}
