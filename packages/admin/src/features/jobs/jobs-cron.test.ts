import { createTranslator } from '@kromatv/core';
import { formatTime } from '@kromatv/ui/intl';
import { describe, expect, it } from 'vitest';
import { cronInWords, parseCron } from '#admin/features/jobs/jobs-cron';

type Language = Parameters<typeof cronInWords>[1];

const english: Language = {
  locale: 'en',
  t: createTranslator('en'),
  time: (at) => formatTime({ locale: 'en', timeFormat: null }, at),
};
const french: Language = {
  locale: 'fr',
  t: createTranslator('fr'),
  time: (at) => formatTime({ locale: 'fr', timeFormat: null }, at),
};

const onTwentyFour: Language['time'] = (at) => formatTime({ locale: 'en', timeFormat: '24h' }, at);

describe('reading a cron expression', () => {
  it.each([
    ['*/10 * * * *', { kind: 'interval', unit: 'minute', count: 10 }],
    ['* * * * *', { kind: 'interval', unit: 'minute', count: 1 }],
    ['23 */6 * * *', { kind: 'interval', unit: 'hour', count: 6 }],
    ['11 * * * *', { kind: 'interval', unit: 'hour', count: 1 }],
    ['30 4 * * *', { kind: 'daily', hour: 4, minute: 30 }],
    ['0 3 * * 0', { kind: 'weekly', weekday: 0, hour: 3, minute: 0 }],
    ['0 3 * * 7', { kind: 'weekly', weekday: 0, hour: 3, minute: 0 }],
    ['0 3 1 * *', { kind: 'monthly', day: 1, hour: 3, minute: 0 }],
    ['  0   4 * * *  ', { kind: 'daily', hour: 4, minute: 0 }],
  ])('reads %s as a plan it can say', (expr, plan) => {
    expect(parseCron(expr)).toEqual(plan);
  });

  it.each([
    '',
    'whenever you like',
    '@daily',
    '0 0 4 * * *',
    '0 4 * 1 *',
    '0 4,16 * * *',
    '0 4 * * 1-5',
    '0 4 1 * 1',
    '*/7 * * * *',
    '0 */5 * * *',
    '0 24 * * *',
    '60 4 * * *',
    '0 4 32 * *',
    '0 4 * * 8',
  ])('leaves %j to its raw form', (expr) => {
    expect(parseCron(expr)).toBeNull();
  });
});

describe('a schedule in words', () => {
  it.each([
    ['0 4 * * *', 'Tous les jours à 04:00'],
    ['*/10 * * * *', 'Toutes les 10 minutes'],
    ['23 */6 * * *', 'Toutes les 6 heures'],
    ['11 * * * *', 'Toutes les heures'],
    ['0 3 * * 0', 'Chaque dimanche à 03:00'],
    ['0 3 1 * *', 'Le 1er de chaque mois à 03:00'],
    ['0 3 15 * *', 'Le 15 de chaque mois à 03:00'],
  ])('says %s in French', (expr, words) => {
    expect(cronInWords(expr, french)).toBe(words);
  });

  it.each([
    ['*/1 * * * *', 'Every minute'],
    ['30 4 * * *', 'Every day at 4:30 AM'],
    ['0 3 * * 1', 'Every Monday at 3:00 AM'],
  ])('says %s in English', (expr, words) => {
    expect(cronInWords(expr, english)).toBe(words);
  });

  it('says the time on the clock the reader chose', () => {
    expect(cronInWords('30 16 * * *', { ...english, time: onTwentyFour })).toBe(
      'Every day at 16:30',
    );
  });

  it('says nothing of an expression it cannot read', () => {
    expect(cronInWords('0 4 * * 1-5', french)).toBeNull();
  });
});
