import { describe, expect, it, vi } from 'vitest';
import { formatElapsed, formatStamp, formatTime } from './intl-dates';
import { english, french } from './language.fixture';

const NOW = Date.parse('2024-06-15T12:00:00Z');

const FRENCH = { locale: 'fr', timeFormat: null } as const;
const ENGLISH = { locale: 'en', timeFormat: null } as const;

describe('formatTime', () => {
  it('writes the hour and the minute, and more when asked', () => {
    const at = new Date(2024, 5, 15, 20, 5, 9).getTime();
    const seconds = { hour: '2-digit', minute: '2-digit', second: '2-digit' } as const;

    expect(formatTime(FRENCH, at)).toBe('20:05');
    expect(formatTime(ENGLISH, new Date(at).toISOString())).toMatch(/^8:05\sPM$/);
    expect(formatTime(FRENCH, at, seconds)).toBe('20:05:09');
    expect(formatTime(FRENCH, at, { weekday: 'long', hour: 'numeric' })).toBe('samedi 20 h');
  });

  it.each([
    ['fr', '09:07', '9:07 AM'],
    ['de', '09:07', '9:07 AM'],
    ['es', '9:07', '9:07 a. m.'],
  ])('pads the hour in %s as the language does, and never before a.m.', (locale, own, twelve) => {
    const at = new Date(2024, 5, 15, 9, 7).getTime();
    const chosen = formatTime({ locale, timeFormat: '12h' }, at);
    const stamped = formatStamp({ locale, timeFormat: '12h' }, at);

    expect(formatTime({ locale, timeFormat: null }, at)).toBe(own);
    expect(formatTime({ locale, timeFormat: '24h' }, at)).toBe(own);
    expect(chosen?.replaceAll(/\s/g, ' ')).toBe(twelve);
    expect(stamped?.replaceAll(/\s/g, ' ')).toContain(` ${twelve}`);
  });

  it.each([null, undefined, '', 'not-a-date'])('writes nothing for %j', (at) => {
    expect(formatTime(FRENCH, at)).toBeNull();
  });
});

const ago = (minutes: number) => formatElapsed(english, NOW - minutes * 60_000, NOW);

describe('formatElapsed', () => {
  it('handles a missing or unparseable timestamp', () => {
    expect(formatElapsed(french, null, NOW)).toBe('jamais');
    expect(formatElapsed(french, '', NOW)).toBe('jamais');
    expect(formatElapsed(english, undefined, NOW)).toBe('never');
    expect(formatElapsed(french, 'not-a-date', NOW)).toBe('-');
  });

  it('reads a French relative label from an ISO timestamp', () => {
    expect(formatElapsed(french, '2024-06-15T11:59:30Z', NOW)).toBe("à l'instant");
    expect(formatElapsed(french, '2024-06-15T11:55:00Z', NOW)).toBe('il y a 5\u00a0min');
    expect(formatElapsed(french, '2024-06-15T09:00:00Z', NOW)).toBe('il y a 3\u00a0h');
    expect(formatElapsed(french, '2024-06-14T11:00:00Z', NOW)).toBe('hier');
    expect(formatElapsed(french, '2024-06-12T12:00:00Z', NOW)).toBe('il y a 3\u00a0j');
  });

  it('says avant-hier in French, which no hand-written ladder here ever did', () => {
    expect(formatElapsed(french, '2024-06-13T11:00:00Z', NOW)).toBe('avant-hier');
  });

  it('reads an English relative label from the same timestamps', () => {
    expect(formatElapsed(english, '2024-06-15T11:59:30Z', NOW)).toBe('just now');
    expect(formatElapsed(english, '2024-06-15T11:55:00Z', NOW)).toBe('5 min. ago');
    expect(formatElapsed(english, '2024-06-15T09:00:00Z', NOW)).toBe('3 hr. ago');
    expect(formatElapsed(english, '2024-06-14T11:00:00Z', NOW)).toBe('yesterday');
    expect(formatElapsed(english, '2024-06-12T12:00:00Z', NOW)).toBe('3 days ago');
  });

  it('reads epoch milliseconds as readily as an ISO string', () => {
    const iso = '2024-06-15T11:55:00Z';

    expect(formatElapsed(french, Date.parse(iso), NOW)).toBe(formatElapsed(french, iso, NOW));
  });

  it('changes unit at the hour, the day and the thirtieth day', () => {
    expect(ago(1)).toBe('1 min. ago');
    expect(ago(59)).toBe('59 min. ago');
    expect(ago(60)).toBe('1 hr. ago');
    expect(ago(24 * 60 - 1)).toBe('23 hr. ago');
    expect(ago(24 * 60)).toBe('yesterday');
    expect(ago(30 * 24 * 60 - 1)).toBe('29 days ago');
    expect(ago(30 * 24 * 60)).toBe('5/16/24');
  });

  it('reads a moment still to come as now', () => {
    expect(formatElapsed(english, NOW + 60_000, NOW)).toBe('just now');
  });

  it('counts from the present when no moment is given', () => {
    expect(formatElapsed(english, Date.now() - 5.5 * 60_000)).toBe('5 min. ago');
  });

  it('falls back to an absolute date past a month, ordered for the locale', () => {
    expect(formatElapsed(french, '2024-05-06T12:00:00Z', NOW)).toBe('06/05/2024');
    expect(formatElapsed(english, '2024-05-06T12:00:00Z', NOW)).toBe('5/6/24');
  });
});

describe('formatStamp', () => {
  it('writes the date and the time of day in the order of the locale', () => {
    const at = new Date(2024, 4, 6, 14, 5).getTime();

    expect(formatStamp(FRENCH, at)).toBe('6 mai 2024, 14:05');
    expect(formatStamp(ENGLISH, at)).toMatch(/^May 6, 2024, 2:05\sPM$/);
  });

  it('writes nothing for a moment it does not have or cannot read', () => {
    expect(formatStamp(FRENCH, null)).toBeNull();
    expect(formatStamp(FRENCH, undefined)).toBeNull();
    expect(formatStamp(FRENCH, '')).toBeNull();
    expect(formatStamp(FRENCH, 'not-a-date')).toBeNull();
  });
});

function refuses(): never {
  throw new TypeError('unsupported');
}

const withBroken = async (
  name: 'RelativeTimeFormat' | 'DateTimeFormat',
  read: (dates: typeof import('./intl-dates')) => void,
) => {
  vi.resetModules();
  const had = Intl[name];
  Reflect.set(Intl, name, refuses);
  try {
    read(await import('./intl-dates'));
  } finally {
    Reflect.set(Intl, name, had);
  }
};

describe('an engine without the Intl constructors', () => {
  it('gives the absolute date when there is no relative formatter', async () => {
    await withBroken('RelativeTimeFormat', (dates) => {
      expect(dates.formatElapsed(french, '2024-06-15T11:55:00Z', NOW)).toBe('15/06/2024');
    });
  });

  it('writes the date in digits where the engine does not know date styles', async () => {
    const Known = Intl.DateTimeFormat;
    vi.resetModules();
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function made(locale, options) {
      return options?.dateStyle ? refuses() : new Known(locale, options);
    });

    const dates = await import('./intl-dates');

    expect(dates.formatElapsed(english, '2024-05-06T12:00:00Z', NOW)).toBe('05/06/2024');
  });

  it('falls back to plain ISO when no date formatter builds', async () => {
    await withBroken('DateTimeFormat', (dates) => {
      expect(dates.formatElapsed(french, '2024-05-06T12:00:00Z', NOW)).toBe('2024-05-06');
      expect(dates.formatStamp(FRENCH, '2024-05-06T12:00:00Z')).toBe('2024-05-06 12:00');
      expect(dates.formatTime(FRENCH, new Date(2024, 5, 15, 9, 5).getTime())).toBe('09:05');
    });
  });
});
