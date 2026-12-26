import { describe, expect, it } from 'vitest';
import { weeksOf } from './calendar-dates';
import { type CalendarBounds, landing, leavesWeeks, moveOf, pageFor } from './calendar-keys';

const OPEN: CalendarBounds = {
  min: undefined,
  max: undefined,
  weekStart: 0,
  available: () => true,
};

const LTR = { dir: 'ltr', shift: false } as const;

describe('calendar keys', () => {
  it('steps a day across, mirrored in a language written right to left', () => {
    expect(moveOf('ArrowRight', LTR)).toEqual({ by: 'day', step: 1 });
    expect(moveOf('ArrowRight', { dir: 'rtl', shift: false })).toEqual({ by: 'day', step: -1 });
    expect(moveOf('left', LTR)).toEqual({ by: 'day', step: -1 });
  });

  it('turns a month into a year under Shift', () => {
    expect(moveOf('PageDown', LTR)).toEqual({ by: 'month', step: 1 });
    expect(moveOf('PageUp', { dir: 'ltr', shift: true })).toEqual({ by: 'year', step: -1 });
  });

  it('leaves a key it does not answer to', () => {
    expect(moveOf('Tab', LTR)).toBeNull();
    expect(moveOf('enter', LTR)).toBeNull();
  });

  it('lands a week, a month and the ends of the week away', () => {
    expect(landing('2026-11-25', { by: 'week', step: 1 }, OPEN)).toBe('2026-12-02');
    expect(landing('2026-01-31', { by: 'month', step: 1 }, OPEN)).toBe('2026-02-28');
    expect(landing('2026-11-25', { by: 'weekEdge', step: -1 }, OPEN)).toBe('2026-11-22');
    expect(landing('2026-11-25', { by: 'weekEdge', step: 1 }, OPEN)).toBe('2026-11-28');
  });

  it('steps over the days nobody may pick', () => {
    const bounds = { ...OPEN, available: (date: string) => date !== '2026-11-26' };

    expect(landing('2026-11-25', { by: 'day', step: 1 }, bounds)).toBe('2026-11-27');
  });

  it('stays at the end of the range it may move in', () => {
    const bounds = { ...OPEN, min: '2026-11-03', max: '2026-11-30' };

    expect(landing('2026-11-30', { by: 'day', step: 1 }, bounds)).toBeNull();
    expect(landing('2026-11-20', { by: 'month', step: 1 }, bounds)).toBe('2026-11-30');
    expect(landing('2026-11-20', { by: 'month', step: -1 }, bounds)).toBe('2026-11-03');
  });

  it('stays put when no day ahead may be picked', () => {
    const bounds = { ...OPEN, max: '2026-11-30', available: (date: string) => date < '2026-11-28' };

    expect(landing('2026-11-27', { by: 'day', step: 1 }, bounds)).toBeNull();
  });

  it('turns the page as little as it can to show a date', () => {
    expect(pageFor('2026-12-01', '2026-11', 1)).toBe('2026-12');
    expect(pageFor('2026-12-01', '2026-11', 2)).toBe('2026-11');
    expect(pageFor('2027-01-01', '2026-11', 2)).toBe('2026-12');
    expect(pageFor('2026-10-31', '2026-11', 2)).toBe('2026-10');
  });

  it('hands a week step off the first or last row to the navigator', () => {
    const weeks = weeksOf('2026-11', { weekStart: 0, fixedWeeks: false });

    expect(leavesWeeks('2026-11-03', { by: 'week', step: -1 }, weeks)).toBe(true);
    expect(leavesWeeks('2026-11-24', { by: 'week', step: 1 }, weeks)).toBe(false);
    expect(leavesWeeks('2026-11-30', { by: 'week', step: 1 }, weeks)).toBe(true);
    expect(leavesWeeks('2026-11-30', { by: 'day', step: 1 }, weeks)).toBe(false);
  });
});
