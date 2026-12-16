import { CardSection } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { sectionRows, titleTarget } from './row-entry';
import { movieEntry, showEntry } from './row-entry.fixture';

const trending = CardSection.parse({
  id: 'trending',
  title: 'Trending',
  layout: 'ranked',
  notes: { shw_1: '2 new episodes' },
  items: [movieEntry('itm_1', 'Heat'), showEntry('shw_1', 'Andor')],
});

describe('the rows of a section', () => {
  it("ranks each title from 1 in the server's order", () => {
    expect(sectionRows(trending).map(({ rank }) => rank)).toEqual([1, 2]);
  });

  it('gives each title the note the server wrote for it, and none to the rest', () => {
    expect(sectionRows(trending).map(({ note }) => note)).toEqual([null, '2 new episodes']);
  });
});

describe('the page a title opens', () => {
  it("is a film's own for a film", () => {
    expect(titleTarget(movieEntry('itm_1', 'Heat'))).toEqual({ type: 'movie', id: 'itm_1' });
  });

  it("is a show's own for a show", () => {
    expect(titleTarget(showEntry('shw_1', 'Andor'))).toEqual({ type: 'show', id: 'shw_1' });
  });
});
