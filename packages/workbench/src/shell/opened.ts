import type { StoryEntry } from '../discovery/entry';
import type { Page } from '../page/page';
import type { View, WorkbenchLocation } from '../router/router';

interface Opened {
  entry: StoryEntry;
  page?: Page;
  view: View;
}

interface Library {
  entries: readonly StoryEntry[];
  pages?: readonly Page[];
}

function articleAt(at: WorkbenchLocation, pages: readonly Page[]): Page | undefined {
  if (at.page) {
    return pages.find((page) => page.id === at.page);
  }
  return at.story ? undefined : pages[0];
}

/** What an address opens. One naming nothing opens the first article, one
 * naming a component that is gone opens the first component, and a library
 * with no component opens nothing. */
function openedAt(at: WorkbenchLocation, { entries, pages = [] }: Library): Opened | null {
  const entry = entries.find((candidate) => candidate.id === at.story) ?? entries[0];
  if (!entry) {
    return null;
  }
  return { entry, page: articleAt(at, pages), view: at.view ?? 'preview' };
}

export type { Library, Opened };
export { openedAt };
