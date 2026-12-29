import { afterEach, describe, expect, it, vi } from 'vitest';
import { plainTime, regionTimeFormat, type TimeReader, timeWriter } from './time-format';

const EVENING = new Date(2026, 0, 2, 20, 15);
const MIDNIGHT = new Date(2026, 0, 2, 0, 5);
const TIME = { hour: 'numeric', minute: '2-digit' } as const;
const STAMPS = [
  { dateStyle: 'medium', timeStyle: 'short' },
  { year: 'numeric', month: 'short', day: 'numeric', ...TIME },
] as const;

const spaced = (text: string | undefined) => text?.replaceAll(/\s/g, ' ');

const written = (reader: TimeReader, at: Date) => timeWriter(reader, [TIME])?.format(at);

type Options = Intl.DateTimeFormatOptions;

async function onEngine(
  hears: (options: Options) => Options,
  read: (engine: typeof import('./time-format')) => void,
) {
  const Known = Intl.DateTimeFormat;
  vi.resetModules();
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function made(locale, options = {}) {
    return new Known(locale, hears(options));
  });
  read(await import('./time-format'));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a time of day on the clock its reader chose', () => {
  it.each([
    ['ar', '8:15 م', '20:15'],
    ['de', '8:15 PM', '20:15'],
    ['en', '8:15 PM', '20:15'],
    ['es', '8:15 p. m.', '20:15'],
    ['fr', '8:15 PM', '20:15'],
    ['ja', '午後8:15', '20:15'],
    ['ko', '오후 8:15', '20:15'],
    ['pt', '8:15 PM', '20:15'],
    ['vi', '8:15 CH', '20:15'],
    ['zh-Hans', '下午8:15', '20:15'],
  ])('is written in %s on either', (locale, twelve, twentyFour) => {
    expect(spaced(written({ locale, timeFormat: '12h' }, EVENING))).toBe(twelve);
    expect(written({ locale, timeFormat: '24h' }, EVENING)).toBe(twentyFour);
  });

  it('follows the language when none was chosen', () => {
    expect(written({ locale: 'en', timeFormat: null }, EVENING)).toMatch(/^8:15\sPM$/);
    expect(written({ locale: 'de', timeFormat: null }, EVENING)).toBe('20:15');
  });

  it('reads midnight as 12 or as 0', () => {
    expect(written({ locale: 'en', timeFormat: '12h' }, MIDNIGHT)).toMatch(/^12:05\sAM$/);
    expect(written({ locale: 'en', timeFormat: '24h' }, MIDNIGHT)).toBe('00:05');
  });

  it('writes a date with it the same way', () => {
    const stamp = timeWriter({ locale: 'en', timeFormat: '24h' }, STAMPS)?.format(EVENING);

    expect(stamp).toBe('Jan 2, 2026, 20:15');
  });

  it('is built once for a reader', () => {
    const reader: TimeReader = { locale: 'en', timeFormat: '24h' };

    expect(timeWriter(reader, [TIME])).toBe(timeWriter({ ...reader }, [{ ...TIME }]));
  });
});

describe('an engine that does not hear every option', () => {
  it('is told in its own words where it skips hourCycle', async () => {
    await onEngine(
      (options) => ({ ...options, hourCycle: undefined }),
      (engine) => {
        const twelve = engine.timeWriter({ locale: 'de', timeFormat: '12h' }, [TIME]);
        const twentyFour = engine.timeWriter({ locale: 'en', timeFormat: '24h' }, [TIME]);

        expect(twelve?.format(EVENING)).toMatch(/^8:15\sPM$/);
        expect(twentyFour?.format(EVENING)).toBe('20:15');
      },
    );
  });

  it('is not used where it writes midnight as 24', async () => {
    await onEngine(
      ({ hourCycle, hour12, ...heard }) =>
        hourCycle === 'h23' || hour12 === false ? { ...heard, hourCycle: 'h24' } : heard,
      (engine) => {
        expect(engine.timeWriter({ locale: 'en', timeFormat: '24h' }, [TIME])).toBeNull();
      },
    );
  });

  it.each([
    [null, '2. Jan. 2026, 20:15'],
    ['12h', '2. Jan. 2026, 8:15 PM'],
    ['24h', '2. Jan. 2026, 20:15'],
  ] as const)(
    'writes a date and a time by their parts where it knows no styles, on %s',
    async (timeFormat, stamp) => {
      await onEngine(
        (options) => ({ ...options, dateStyle: undefined, timeStyle: undefined }),
        (engine) => {
          const writer = engine.timeWriter({ locale: 'de', timeFormat }, STAMPS);

          expect(spaced(writer?.format(EVENING))).toBe(stamp);
        },
      );
    },
  );

  it('answers nothing for a language no engine knows', () => {
    expect(timeWriter({ locale: 'not a locale', timeFormat: null }, [TIME])).toBeNull();
  });
});

describe('a time of day in plain figures', () => {
  it.each([
    [0, '12:05 AM', '00:05'],
    [9, '9:05 AM', '09:05'],
    [12, '12:05 PM', '12:05'],
    [22, '10:05 PM', '22:05'],
  ])('reads hour %i on either clock', (hour, twelve, twentyFour) => {
    const at = new Date(2026, 0, 2, hour, 5);

    expect(plainTime(at, '12h')).toBe(twelve);
    expect(plainTime(at, '24h')).toBe(twentyFour);
    expect(plainTime(at, null)).toBe(twentyFour);
  });
});

describe('the clock of where the device says it is', () => {
  it.each([
    ['en', ['en-GB', 'en-US'], '24h'],
    ['en', ['en-US'], '12h'],
    ['en', ['fr-CH', 'en-CH'], '24h'],
    ['es', ['es-MX'], '12h'],
    ['es', ['es-419'], '12h'],
    ['zh-Hans', ['zh-CN'], '24h'],
    ['zh-Hans', ['zh-Hant-TW'], '12h'],
  ])('is read for %s from %j', (locale, languages, clock) => {
    vi.stubGlobal('navigator', { languages });

    expect(regionTimeFormat(locale)).toBe(clock);
  });

  it('is 24 hours for an English screen where people read 24 hours', () => {
    vi.stubGlobal('navigator', { languages: ['fr-CH', 'en'] });

    expect(regionTimeFormat('en')).toBe('24h');
  });

  it('keeps the habit of French on a device set to the United States', () => {
    vi.stubGlobal('navigator', { languages: ['en-US'] });

    expect(regionTimeFormat('fr')).toBeNull();
  });

  it.each([
    ['a language without a region', ['en']],
    ['a script that is no region', ['en-Latn']],
    ['a region of another language on 12 hours', ['ko-KR', 'fr-CH']],
    ['nothing at all', []],
  ])('is left open by %s', (_what, languages) => {
    vi.stubGlobal('navigator', { languages });

    expect(regionTimeFormat('en')).toBeNull();
  });
});
