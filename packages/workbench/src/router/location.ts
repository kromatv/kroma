import type { View } from './view';

interface WorkbenchLocation {
  story?: string;
  view?: View;
  /** An article, addressed on its own. A page and a story are never both open. */
  page?: string;
  /** A section of the open article, by its slug. Written as the fragment, so a
   *  link to one is a link anyone can paste. */
  section?: string;
  shot?: boolean;
}

/** Where a navigation leads. A story and an article are two addresses, so
 * opening either drops the other, and a section stays with its own article. */
function merge(prev: WorkbenchLocation, next: WorkbenchLocation): WorkbenchLocation {
  const at = { ...prev, ...next };
  if (next.story !== undefined) {
    return { ...at, page: undefined, section: undefined };
  }
  if (next.page !== undefined && next.page !== prev.page) {
    return { ...at, story: undefined, view: undefined, section: next.section };
  }
  return at;
}

export type { WorkbenchLocation };
export { merge };
