import type { CardSection } from '@kromatv/client/media';

const FOR_YOU = 'for-you';

/** The row of the home a search offers before a word is typed: what is picked for the viewer, or
 *  the first row that holds a title where the home has no such row. */
export function suggestedSection(sections: readonly CardSection[]): CardSection | undefined {
  const filled = sections.filter(({ items }) => items.length > 0);
  return filled.find(({ id }) => id === FOR_YOU) ?? filled[0];
}
