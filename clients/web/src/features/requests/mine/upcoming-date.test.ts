import { describe, expect, it } from 'vitest';
import { upcomingDate } from './upcoming-date';

const NOON = new Date('2027-01-14T12:00:00Z');

describe('the date a request is due', () => {
  it('is written as the reader’s language does', () => {
    expect(upcomingDate('2027-02-03', 'en', NOON)).toBe('2/3/2027');
    expect(upcomingDate('2027-02-03', 'fr', NOON)).toBe('03/02/2027');
  });

  it('still counts on the day itself', () => {
    expect(upcomingDate('2027-01-14', 'en', NOON)).toBe('1/14/2027');
  });

  it('counts the day where the reader is, late in the evening as well', () => {
    const lateEvening = new Date(2027, 0, 14, 23, 30);
    const justAfterMidnight = new Date(2027, 0, 14, 0, 30);

    expect(upcomingDate('2027-01-14', 'en', lateEvening)).toBe('1/14/2027');
    expect(upcomingDate('2027-01-13', 'en', justAfterMidnight)).toBeNull();
  });

  it('is null once gone by, and when nobody knows it', () => {
    expect(upcomingDate('2027-01-13', 'en', NOON)).toBeNull();
    expect(upcomingDate(null, 'en', NOON)).toBeNull();
  });
});
