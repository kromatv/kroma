import { describe, expect, it } from 'vitest';
import { dayOf, monthStart, nextMonth } from './calendar';

const at = (iso: string) => Date.parse(iso) / 1000;

describe('the calendar', () => {
  it('counts days and months in UTC', () => {
    const lastSecond = at('2027-01-31T23:59:59Z');

    expect(dayOf(lastSecond)).toBe('2027-01-31');
    expect(dayOf(lastSecond + 1)).toBe('2027-02-01');
    expect(monthStart(lastSecond)).toBe('2027-01-01');
    expect(monthStart(lastSecond + 1)).toBe('2027-02-01');
  });

  it('starts the next month on its first second, over a year too', () => {
    expect(nextMonth(at('2027-02-10T12:00:00Z'))).toBe(at('2027-03-01T00:00:00Z'));
    expect(nextMonth(at('2027-12-31T23:59:59Z'))).toBe(at('2028-01-01T00:00:00Z'));
  });
});
