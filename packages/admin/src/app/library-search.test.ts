import { describe, expect, it } from 'vitest';
import { libraryParamsOf, librarySearchOf } from '#admin/app/library-search';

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

describe('the address a library page writes', () => {
  it('names nothing on every title', () => {
    expect(libraryParamsOf({ tab: 'titles', view: 'all' })).toEqual({
      tab: undefined,
      view: undefined,
    });
  });

  it('names a tab and a view the page does not open on by default', () => {
    const search = { tab: 'upcoming', view: 'missing' } as const;

    expect(libraryParamsOf(search)).toEqual(search);
  });
});
