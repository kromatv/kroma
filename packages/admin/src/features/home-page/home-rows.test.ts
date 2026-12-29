import type { HomeRows } from '@kromatv/client/admin';
import { describe, expect, it } from 'vitest';
import {
  listedRows,
  withAutomatic,
  withMoved,
  withShown,
} from '#admin/features/home-page/home-rows';

const rows = (arranged: Partial<HomeRows> = {}): HomeRows => ({
  kinds: ['for-you', 'trending', 'genre'],
  order: [],
  hidden: [],
  ...arranged,
});

const listed = (home: HomeRows) => listedRows(home).map(({ kind, shown }) => [kind, shown]);

describe('the rows of the home page', () => {
  it('are listed in the order of the admin, then in the one the server writes them', () => {
    expect(listed(rows({ order: ['genre'], hidden: ['trending'] }))).toEqual([
      ['genre', true],
      ['for-you', true],
      ['trending', false],
    ]);
  });

  it('leave out a kind the app has no words for, and still send it back', () => {
    const home = rows({ kinds: ['for-you', 'from-tomorrow', 'genre'] });

    expect(listed(home)).toEqual([
      ['for-you', true],
      ['genre', true],
    ]);
    expect(withMoved(home, { from: 1, by: -1 })).toEqual({
      order: ['genre', 'for-you', 'from-tomorrow'],
      hidden: [],
    });
  });

  it('keep the automatic order while one is only hidden', () => {
    expect(withShown(rows(), { id: 'genre', shown: false })).toEqual({
      order: [],
      hidden: ['genre'],
    });
  });

  it('stay as they are listed when the automatic order goes off, and lose it when it is back', () => {
    const home = rows({ order: ['genre'], hidden: ['trending'] });

    expect(withAutomatic(home, { isAutomatic: false })).toEqual({
      order: ['genre', 'for-you', 'trending'],
      hidden: ['trending'],
    });
    expect(withAutomatic(home, { isAutomatic: true })).toEqual({
      order: [],
      hidden: ['trending'],
    });
  });
});
