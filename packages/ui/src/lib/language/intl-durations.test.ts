import { describe, expect, it } from 'vitest';
import {
  formatDuration,
  formatHours,
  formatTimecode,
  formatTimecodeMs,
  formatUptime,
} from './intl-durations';
import { english, french, wordless } from './language.fixture';

describe('formatTimecode', () => {
  it('omits the hour when under an hour', () => {
    expect(formatTimecode(0)).toBe('0:00');
    expect(formatTimecode(9)).toBe('0:09');
    expect(formatTimecode(247)).toBe('4:07');
  });

  it('shows hours with zero-padded minutes above an hour', () => {
    expect(formatTimecode(3847)).toBe('1:04:07');
    expect(formatTimecode(3600)).toBe('1:00:00');
    expect(formatTimecode(2 * 3600 - 60)).toBe('1:59:00');
  });

  it('clamps NaN and negatives to zero', () => {
    expect(formatTimecode(-5)).toBe('0:00');
    expect(formatTimecode(Number.NaN)).toBe('0:00');
  });

  it('reads milliseconds through the ms variant', () => {
    expect(formatTimecodeMs(3_847_000)).toBe('1:04:07');
    expect(formatTimecodeMs(0)).toBe('0:00');
  });

  it('reads a missing number of milliseconds as zero', () => {
    expect(formatTimecodeMs(Number.NaN)).toBe('0:00');
  });
});

describe('formatHours', () => {
  it('gives one decimal in the locale', () => {
    expect(formatHours(french, 14.3 * 3_600_000)).toBe('14,3 h');
    expect(formatHours(english, 14.3 * 3_600_000)).toBe('14.3 h');
    expect(formatHours(french, 0)).toBe('0,0 h');
  });

  it('reads a missing number of milliseconds as zero', () => {
    expect(formatHours(english, Number.NaN)).toBe('0.0 h');
  });

  it('takes its unit from the catalog of the language on screen', () => {
    expect(formatHours({ locale: 'en', t: wordless.t }, 1.5 * 3_600_000)).toBe('format.hours:1.5');
  });
});

describe('formatDuration', () => {
  it('drops the hour below sixty minutes', () => {
    expect(formatDuration(french.t, 8 * 60_000)).toBe('8 min');
    expect(formatDuration(french.t, 0)).toBe('0 min');
    expect(formatDuration(french.t, 59 * 60_000)).toBe('59 min');
  });

  it('reads a missing number of milliseconds as zero', () => {
    expect(formatDuration(french.t, Number.NaN)).toBe('0 min');
  });

  it('zero-pads the minutes beside an hour', () => {
    expect(formatDuration(french.t, (4 * 60 + 9) * 60_000)).toBe('4 h 09 min');
    expect(formatDuration(english.t, (4 * 60 + 29) * 60_000)).toBe('4 h 29 min');
    expect(formatDuration(english.t, 60 * 60_000)).toBe('1 h 00 min');
  });
});

describe('formatUptime', () => {
  it('scales from minutes to days', () => {
    expect(formatUptime(french.t, 8 * 60)).toBe('8 min');
    expect(formatUptime(french.t, 4 * 3600 + 12 * 60)).toBe('4 h 12 min');
  });

  it('moves to the next scale at a whole hour and at a whole day', () => {
    expect(formatUptime(french.t, 3600 - 1)).toBe('59 min');
    expect(formatUptime(french.t, 3600)).toBe('1 h 00 min');
    expect(formatUptime(french.t, 86400 - 1)).toBe('23 h 59 min');
    expect(formatUptime(french.t, 86400)).toBe('1 j 00 h');
    expect(formatUptime(french.t, 2 * 86400 - 1)).toBe('1 j 23 h');
  });

  it('names the day in the reader language', () => {
    expect(formatUptime(french.t, 18 * 86400 + 4 * 3600)).toBe('18 j 04 h');
    expect(formatUptime(english.t, 18 * 86400 + 4 * 3600)).toBe('18 d 04 h');
  });
});
