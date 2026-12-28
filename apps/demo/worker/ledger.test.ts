import { describe, expect, it } from 'vitest';
import { type Book, charge, hasRoom, openBook, strike } from './ledger';

const NOON = Date.parse('2026-12-31T12:00:00Z');
const DAY_MS = 86_400_000;
const LIMITS = { month: 10_000, day: 4000, copies: 2 };
const HALF_GB = { seconds: 0, cpuSeconds: 0, sentBytes: 1e7 };

const book = (changes: Partial<Book> = {}): Book => ({
  day: '2026-12-31',
  spentToday: 1000,
  spentThisMonth: 3000,
  running: { a: NOON },
  ...changes,
});

describe('openBook', () => {
  it('begins a book when there is none it can read', () => {
    const empty = { day: '2026-12-31', spentToday: 0, spentThisMonth: 0, running: {} };

    expect(openBook(undefined, NOON)).toEqual(empty);
    expect(openBook({ day: 3 }, NOON)).toEqual(empty);
  });

  it('starts a day, then a month, from nothing', () => {
    const earlier = book({ day: '2026-12-30' });

    expect(openBook(earlier, NOON)).toMatchObject({ spentToday: 0, spentThisMonth: 3000 });
    expect(openBook(earlier, NOON + DAY_MS)).toMatchObject({ spentToday: 0, spentThisMonth: 0 });
  });

  it('forgets a copy that has been silent for five minutes', () => {
    const running = { a: NOON - 299_999, b: NOON - 300_000 };

    expect(openBook(book({ running }), NOON).running).toEqual({ a: NOON - 299_999 });
  });
});

describe('hasRoom', () => {
  it.each([
    ['a copy too many', { running: { a: NOON, b: NOON } }],
    ['the money of the day gone', { spentToday: 4000 }],
    ['the money of the month gone', { spentThisMonth: 10_000 }],
  ])('refuses with %s', (_, changes) => {
    expect(hasRoom(book(), LIMITS)).toBe(true);
    expect(hasRoom(book(changes), LIMITS)).toBe(false);
  });
});

describe('charge', () => {
  it('adds the cost to the day and to the month, and hears the copy', () => {
    const entry = { copy: 'b', usage: HALF_GB, now: NOON + 1 };

    expect(charge(book(), entry, LIMITS)).toEqual({
      book: book({ spentToday: 1500, spentThisMonth: 3500, running: { a: NOON, b: NOON + 1 } }),
      mayGoOn: true,
    });
  });

  it('stops a copy that used the last of the money', () => {
    const entry = { copy: 'a', usage: HALF_GB, now: NOON };

    expect(charge(book({ spentThisMonth: 9500 }), entry, LIMITS).mayGoOn).toBe(false);
  });
});

describe('strike', () => {
  it('leaves the other copies on the list', () => {
    expect(strike(book({ running: { a: 1, b: 2 } }), 'a').running).toEqual({ b: 2 });
  });
});
