import { createTranslator } from '@kromatv/core';
import { formatTime } from '@kromatv/ui/intl';
import { describe, expect, it } from 'vitest';
import { timeAxisNames } from '#admin/features/dashboard/dashboard-time-axis';

type Language = Parameters<typeof timeAxisNames>[2];

const english: Language = {
  locale: 'en',
  t: createTranslator('en'),
  time: (at, shape) => formatTime({ locale: 'en', timeFormat: null }, at, shape),
};
const french: Language = {
  locale: 'fr',
  t: createTranslator('fr'),
  time: (at, shape) => formatTime({ locale: 'fr', timeFormat: null }, at, shape),
};

const START = new Date(2026, 11, 14, 9, 0).getTime();

function samples(count: number, stepSec: number): number[] {
  return Array.from({ length: count }, (_, at) => START + at * stepSec * 1000);
}

describe('the time axis of a metrics chart', () => {
  it('counts a live window back from its newest sample', () => {
    const names = timeAxisNames(samples(120, 3), 3, french);

    expect([names[0], names[59], names[89], names[118], names[119]]).toEqual([
      '−5:57',
      '−3:00',
      '−1:30',
      '−0:03',
      "à l'instant",
    ]);
  });

  it('writes the time of day across a day', () => {
    const names = timeAxisNames(samples(144, 600), 600, english);

    expect([names[0], names[143]]).toEqual(['9:00 AM', '8:50 AM']);
  });

  it('adds the weekday across a week', () => {
    const names = timeAxisNames(samples(168, 3600), 3600, french);

    expect([names[0], names[167]]).toEqual(['lun. 09:00', 'lun. 08:00']);
  });

  it('writes the date across a year', () => {
    const names = timeAxisNames(samples(365, 86_400), 86_400, french);

    expect([names[0], names[364]]).toEqual(['14 déc.', '13 déc.']);
  });

  it('writes the month and year across a longer record', () => {
    const names = timeAxisNames(samples(400, 5 * 86_400), 5 * 86_400, english);

    expect([names[0], names[399]]).toEqual(['Dec 2026', 'May 2032']);
  });

  it.each([3, 600])('names nothing when there is no sample every %i seconds', (stepSec) => {
    expect(timeAxisNames([], stepSec, english)).toEqual([]);
  });
});
