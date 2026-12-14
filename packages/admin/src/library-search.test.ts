import { describe, expect, it } from 'vitest';
import { librarySearchOf } from '#admin/library-search';

describe('the address of the library page', () => {
  it('opens on every title when it names nothing', () => {
    expect(librarySearchOf({})).toEqual({ tab: 'titles', view: 'all' });
  });

  it('keeps the tab and the view it names', () => {
    expect(librarySearchOf({ tab: 'requests', view: 'all' })).toEqual({
      tab: 'requests',
      view: 'all',
    });
  });

  it('drops a tab the page does not have', () => {
    expect(librarySearchOf({ tab: 'trash' }).tab).toBe('titles');
  });
});
