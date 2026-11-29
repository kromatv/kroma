// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useCalendarPage } from './calendar-page.hook';

const TODAY = '2026-11-29';

function page(bounds: { min?: string; max?: string; numberOfMonths?: number }, month: string) {
  return renderHook(() => useCalendarPage({ ...bounds, today: TODAY }, month)).result.current;
}

describe('useCalendarPage', () => {
  it('shows the month asked for, free to turn either way without bounds', () => {
    const shown = page({}, '2026-11');

    expect(shown.months).toEqual(['2026-11']);
    expect(shown.canPrevious).toBe(true);
    expect(shown.canNext).toBe(true);
    expect(shown.allowed('1900-01')).toBe(true);
  });

  it('shows one month for a count below one', () => {
    expect(page({ numberOfMonths: 0.5 }, '2026-11').months).toEqual(['2026-11']);
  });

  it('holds a page of two months so its last one stays inside max', () => {
    const shown = page({ max: '2026-12-31', numberOfMonths: 2 }, '2027-03');

    expect(shown.months).toEqual(['2026-11', '2026-12']);
    expect(shown.canNext).toBe(false);
    expect(shown.canPrevious).toBe(true);
  });

  it('holds the page at min, which it cannot turn back past', () => {
    const shown = page({ min: '2026-05-10' }, '2026-01');

    expect(shown.first).toBe('2026-05');
    expect(shown.canPrevious).toBe(false);
  });

  it('fits a month asked for later between the two bounds', () => {
    const shown = page({ min: '2026-05-10', max: '2026-09-01' }, '2026-07');

    expect([shown.fit('2025-01'), shown.fit('2026-06'), shown.fit('2030-01')]).toEqual([
      '2026-05',
      '2026-06',
      '2026-09',
    ]);
  });

  it('allows only the months between min and max', () => {
    const shown = page({ min: '2026-05-10', max: '2026-09-01' }, '2026-07');

    expect(['2026-04', '2026-05', '2026-09', '2026-10'].map(shown.allowed)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('offers the years from min to max', () => {
    expect(page({ min: '2024-01-01', max: '2026-12-31' }, '2026-11').years).toEqual([
      '2024',
      '2025',
      '2026',
    ]);
  });
});
