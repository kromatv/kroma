import { describe, expect, it } from 'vitest';
import { SavedSearch } from './saved-search';

describe('the url of the saved page', () => {
  it('keeps what its own controls offer', () => {
    const typed = { tab: 'watched', sort: 'title', kind: 'show', unavailable: 'true' };

    const kept = SavedSearch.parse(typed);

    expect(kept).toEqual({ tab: 'watched', sort: 'title', kind: 'show', unavailable: true });
  });

  it('drops what the page shows by default', () => {
    const typed = { tab: 'toWatch', sort: 'recent', kind: 'all', unavailable: false };

    expect(SavedSearch.parse(typed)).toEqual({});
  });

  it('drops a value typed by hand that no control offers', () => {
    const typed = { tab: 'later', sort: 3, kind: ['show'], unavailable: 'yes' };

    expect(SavedSearch.parse(typed)).toEqual({});
  });
});
