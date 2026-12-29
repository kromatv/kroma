import { formatTime } from '@kromatv/ui/intl';
import { describe, expect, it, vi } from 'vitest';
import { dur, rel } from '#admin/features/jobs/jobs-format';

// Pinned to the call's locale, not the runtime's.
const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
type Reader = Parameters<typeof rel>[1];

const ENGLISH: Reader = {
  locale: 'en',
  time: (at, shape) => formatTime({ locale: 'en', timeFormat: null }, at, shape),
};
const FRENCH: Reader = {
  locale: 'fr',
  time: (at, shape) => formatTime({ locale: 'fr', timeFormat: null }, at, shape),
};
const NOW = new Date('2026-01-01T12:00:00Z').getTime();

describe('rel', () => {
  it('formats sub-minute diffs in seconds', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(rel(NOW + 3000, ENGLISH)).toBe(rtf.format(3, 'second'));
    expect(rel(NOW - 5000, ENGLISH)).toBe(rtf.format(-5, 'second'));
  });

  it('rolls up to minutes / hours / days at each boundary', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(rel(NOW + 60_000, ENGLISH)).toBe(rtf.format(1, 'minute')); // exactly 1 min
    expect(rel(NOW + 90_000, ENGLISH)).toBe(rtf.format(2, 'minute'));
    expect(rel(NOW + 7_200_000, ENGLISH)).toBe(rtf.format(2, 'hour'));
    expect(rel(NOW + 3 * 86_400_000, ENGLISH)).toBe(rtf.format(3, 'day'));
  });
});

describe("rel in the reader's language", () => {
  it('follows the locale it is given, not the runtime default', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(rel(NOW + 480_000, FRENCH)).toBe('dans 8 minutes');
    expect(rel(NOW - 360_000, FRENCH)).toBe('il y a 6 minutes');
  });
});

describe('rel on an engine with no relative-time formatter, as on a phone', () => {
  it('writes the day and the time instead', () => {
    vi.stubGlobal('Intl', { DateTimeFormat: Intl.DateTimeFormat, NumberFormat: Intl.NumberFormat });

    expect(rel(new Date(2026, 0, 2, 4, 5).getTime(), FRENCH)).toBe('2 janv., 04:05');
  });
});

describe('dur', () => {
  it('shows whole milliseconds below one second', () => {
    expect(dur(0)).toBe('0 ms');
    expect(dur(820)).toBe('820 ms');
  });

  it('shows one decimal of seconds below a minute', () => {
    expect(dur(1000)).toBe('1.0 s');
    expect(dur(4300)).toBe('4.3 s');
    expect(dur(59_900)).toBe('59.9 s');
  });

  it('shows "M min SS s" from a minute up, zero-padding seconds', () => {
    expect(dur(60_000)).toBe('1 min 00 s');
    expect(dur(125_000)).toBe('2 min 05 s');
  });

  it('rounds to whole seconds first, avoiding a stray "60 s" tail', () => {
    expect(dur(119_600)).toBe('2 min 00 s');
  });
});
