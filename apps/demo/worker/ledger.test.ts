import { describe, expect, it } from 'vitest';
import { type Book, charge, hasRoom, openBook, strike } from './ledger';

const NOON = Date.parse('2026-12-31T12:00:00Z');
const DAY_MS = 86_400_000;
const LIMITS = { month: 10_000, day: 4000, copies: 3, copiesEach: 2 };
const PLAN_BYTES = 250e9;
const TEN_MB = { seconds: 0, cpuSeconds: 0, sentBytes: 1e7 };

const heard = (heardAt: number, from = 'home') => ({ heardAt, from });

const book = (changes: Partial<Book> = {}): Book => ({
  day: '2026-12-31',
  spentToday: 1000,
  spentThisMonth: 3000,
  sentThisMonth: PLAN_BYTES,
  running: { a: heard(NOON) },
  ...changes,
});

describe('openBook', () => {
  it('begins a book when there is none it can read', () => {
    const nothing = { spentToday: 0, spentThisMonth: 0, sentThisMonth: 0 };
    const empty = { day: '2026-12-31', ...nothing, running: {} };

    expect(openBook(undefined, NOON)).toEqual(empty);
    expect(openBook({ day: 3 }, NOON)).toEqual(empty);
  });

  it('starts a day, then a month, from nothing', () => {
    const earlier = book({ day: '2026-12-30' });

    expect(openBook(earlier, NOON)).toMatchObject({ spentToday: 0, spentThisMonth: 3000 });
    expect(openBook(earlier, NOON + DAY_MS)).toMatchObject({
      spentToday: 0,
      spentThisMonth: 0,
      sentThisMonth: 0,
    });
  });

  it('forgets a copy that has been silent for five minutes', () => {
    const running = { a: heard(NOON - 299_999), b: heard(NOON - 300_000) };

    expect(openBook(book({ running }), NOON).running).toEqual({ a: running.a });
  });
});

describe('hasRoom', () => {
  it.each([
    [
      'a copy too many',
      { running: { a: heard(NOON, 'b'), b: heard(NOON, 'c'), c: heard(NOON, 'd') } },
    ],
    ['a copy too many for one address', { running: { a: heard(NOON), b: heard(NOON) } }],
    ['the money of the day gone', { spentToday: 4000 }],
    ['the money of the month gone', { spentThisMonth: 10_000 }],
  ])('refuses with %s', (_, changes) => {
    expect(hasRoom(book(), LIMITS, 'home')).toBe(true);
    expect(hasRoom(book(changes), LIMITS, 'home')).toBe(false);
  });
});

describe('charge', () => {
  it('adds the cost to the day and to the month, and hears the copy', () => {
    const entry = { copy: 'a', usage: TEN_MB, now: NOON + 1 };

    expect(charge(book(), entry, LIMITS)).toEqual({
      book: book({
        spentToday: 1500,
        spentThisMonth: 3500,
        sentThisMonth: PLAN_BYTES + 1e7,
        running: { a: heard(NOON + 1) },
      }),
      mayGoOn: true,
    });
  });

  it.each([
    [PLAN_BYTES - 1e7, 0],
    [PLAN_BYTES - 5e6, 250],
    [PLAN_BYTES, 500],
  ])('counts what is sent once the plan includes no more: after %d bytes, %d', (sent, cost) => {
    const entry = { copy: 'a', usage: TEN_MB, now: NOON };

    const { spentThisMonth } = charge(book({ sentThisMonth: sent }), entry, LIMITS).book;

    expect(spentThisMonth).toBe(3000 + cost);
  });

  it('stops a copy that used the last of the money', () => {
    const entry = { copy: 'a', usage: TEN_MB, now: NOON };

    expect(charge(book({ spentThisMonth: 9500 }), entry, LIMITS).mayGoOn).toBe(false);
  });
});

describe('strike', () => {
  it('leaves the other copies on the list', () => {
    expect(strike(book({ running: { a: heard(1), b: heard(2) } }), 'a').running).toEqual({
      b: heard(2),
    });
  });
});
