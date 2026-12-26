import { act, fireEvent, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DirectionRoot } from '#ui/lib/language/direction-root.component';
import { I18nProvider } from '#ui/services/i18n';
import { onScreen } from '#ui/testing';
import { Calendar } from './calendar.component';

const render = (ui: ReactElement) => renderRaw(onScreen(ui));

const onPage = (ui: ReactElement) => renderRaw(<I18nProvider locale="en">{ui}</I18nProvider>);

const day = (name: string) => screen.getByRole('gridcell', { name });

function press(name: string) {
  act(() => {
    fireEvent.click(day(name));
  });
}

function from(name: string) {
  act(() => {
    day(name).focus();
  });
}

function key(name: string, options?: { shiftKey?: boolean }) {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: name, ...options });
}

const focused = () => document.activeElement?.getAttribute('aria-label');

describe('Calendar', () => {
  it('is a grid named after its month, each day a cell named by its whole date', () => {
    render(<Calendar.Root defaultMonth="2026-11" weekStart={0} />);

    expect(screen.getByRole('grid', { name: 'November 2026' })).toBeTruthy();
    expect(screen.getAllByRole('gridcell')).toHaveLength(30);
    expect(day('Saturday, November 28, 2026')).toBeTruthy();
  });

  it('says which day is picked', () => {
    render(<Calendar.Root defaultValue="2026-11-12" />);

    expect(day('Thursday, November 12, 2026').getAttribute('aria-selected')).toBe('true');
    expect(day('Friday, November 13, 2026').getAttribute('aria-selected')).toBe('false');
  });

  it('says which day is today', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 29, 12));

    render(<Calendar.Root />);

    expect(day('Today, Sunday, November 29, 2026')).toBeTruthy();
  });

  it('reports the day a press picks', () => {
    const onValueChange = vi.fn();
    render(<Calendar.Root defaultMonth="2026-11" onValueChange={onValueChange} />);

    press('Thursday, November 12, 2026');

    expect(onValueChange).toHaveBeenCalledWith(
      '2026-11-12',
      expect.objectContaining({ reason: 'pick' }),
    );
  });

  it('is one Tab stop, which is the day picked', () => {
    render(<Calendar.Root defaultValue="2026-11-12" />);

    const stops = screen.getAllByRole('gridcell').filter((cell) => cell.tabIndex === 0);

    expect(stops.map((cell) => cell.getAttribute('aria-label'))).toEqual([
      'Thursday, November 12, 2026',
    ]);
  });

  it('moves a day and a week with the arrows, taking the focus along', () => {
    onPage(<Calendar.Root defaultMonth="2026-11" weekStart={0} />);
    from('Thursday, November 12, 2026');

    key('ArrowRight');
    key('ArrowDown');

    expect(focused()).toBe('Friday, November 20, 2026');
  });

  it('turns the page when a day steps past the month', () => {
    const onMonthChange = vi.fn();
    onPage(<Calendar.Root defaultMonth="2026-11" onMonthChange={onMonthChange} />);
    from('Monday, November 30, 2026');

    key('ArrowRight');

    expect(screen.getByRole('grid', { name: 'December 2026' })).toBeTruthy();
    expect(focused()).toBe('Tuesday, December 1, 2026');
    expect(onMonthChange).toHaveBeenCalledWith(
      '2026-12',
      expect.objectContaining({ reason: 'keys' }),
    );
  });

  it('turns a month with Page Down and a year with Shift', () => {
    onPage(<Calendar.Root defaultMonth="2026-11" />);
    from('Thursday, November 12, 2026');

    key('PageDown');
    key('PageUp', { shiftKey: true });

    expect(focused()).toBe('Friday, December 12, 2025');
  });

  it('goes to the ends of the week with Home and End', () => {
    onPage(<Calendar.Root defaultMonth="2026-11" weekStart={1} />);
    from('Thursday, November 12, 2026');

    key('End');

    expect(focused()).toBe('Sunday, November 15, 2026');
  });

  it('steps forward on the left arrow in a language written right to left', () => {
    onPage(
      <DirectionRoot locale="ar">
        <Calendar.Root defaultMonth="2026-11" />
      </DirectionRoot>,
    );
    from('Thursday, November 12, 2026');

    key('ArrowLeft');

    expect(focused()).toBe('Friday, November 13, 2026');
  });

  it('leaves the week step off the first row to whatever is around the grid', () => {
    onPage(<Calendar.Root defaultMonth="2026-11" weekStart={0} />);
    from('Tuesday, November 3, 2026');

    const kept = fireEvent.keyDown(day('Tuesday, November 3, 2026'), { key: 'ArrowUp' });

    expect(kept).toBe(true);
    expect(screen.getByRole('grid', { name: 'November 2026' })).toBeTruthy();
  });

  it('draws a day nobody may pick as unavailable, and the arrows step over it', () => {
    onPage(<Calendar.Root defaultMonth="2026-11" unavailable={(date) => date === '2026-11-13'} />);
    from('Thursday, November 12, 2026');

    key('ArrowRight');

    expect(day('Friday, November 13, 2026').getAttribute('aria-disabled')).toBe('true');
    expect(focused()).toBe('Saturday, November 14, 2026');
  });

  it('stops at the last day open to a pick', () => {
    onPage(<Calendar.Root defaultMonth="2026-11" max="2026-11-12" />);
    from('Thursday, November 12, 2026');

    key('ArrowRight');

    expect(focused()).toBe('Thursday, November 12, 2026');
  });

  it('is no Tab stop while disabled', () => {
    render(<Calendar.Root disabled defaultMonth="2026-11" />);

    const stops = screen.getAllByRole('gridcell').filter((cell) => cell.tabIndex === 0);

    expect(stops).toEqual([]);
  });

  it('picks a span in two presses, and reports it once it is whole', () => {
    const onValueChange = vi.fn();
    render(<Calendar.Root range defaultMonth="2026-11" onValueChange={onValueChange} />);

    press('Friday, November 20, 2026');
    press('Tuesday, November 10, 2026');

    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      { from: '2026-11-10', to: '2026-11-20' },
      expect.objectContaining({ reason: 'span' }),
    );
  });

  it('commits a press on the day already picked, which changes nothing', () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    render(
      <Calendar.Root
        defaultValue="2026-11-12"
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
      />,
    );

    press('Thursday, November 12, 2026');

    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommit).toHaveBeenCalledWith('2026-11-12');
  });

  it('commits a span on its second press only', () => {
    const onValueCommit = vi.fn();
    render(
      <Calendar.Root
        range
        defaultValue={{ from: '2026-11-10', to: '2026-11-20' }}
        onValueCommit={onValueCommit}
      />,
    );

    press('Friday, November 20, 2026');
    press('Tuesday, November 10, 2026');

    expect(onValueCommit).toHaveBeenCalledTimes(1);
    expect(onValueCommit).toHaveBeenCalledWith({ from: '2026-11-10', to: '2026-11-20' });
  });

  it('marks every day of a span as picked', () => {
    render(<Calendar.Root range defaultValue={{ from: '2026-11-10', to: '2026-11-12' }} />);

    const picked = screen
      .getAllByRole('gridcell')
      .filter((cell) => cell.getAttribute('aria-selected') === 'true');

    expect(picked.map((cell) => cell.getAttribute('aria-label'))).toEqual([
      'Tuesday, November 10, 2026',
      'Wednesday, November 11, 2026',
      'Thursday, November 12, 2026',
    ]);
  });

  it('toggles each day under multiple, holding them in order', () => {
    const onValueChange = vi.fn();
    render(<Calendar.Root multiple defaultValue={['2026-11-20']} onValueChange={onValueChange} />);

    press('Tuesday, November 10, 2026');
    press('Friday, November 20, 2026');

    expect(onValueChange.mock.calls.map(([days]) => days)).toEqual([
      ['2026-11-10', '2026-11-20'],
      ['2026-11-10'],
    ]);
  });

  it('does not turn the page back past the first month open to a pick', () => {
    render(<Calendar.Root defaultMonth="2026-11" min="2026-11-05" />);

    expect(
      screen.getByRole('button', { name: 'Previous month' }).getAttribute('aria-disabled'),
    ).toBe('true');
    expect(day('Wednesday, November 4, 2026').getAttribute('aria-disabled')).toBe('true');
  });

  it('turns the page with the arrows of its caption', () => {
    render(<Calendar.Root defaultMonth="2026-11" />);

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    const next = screen.queryByRole('grid', { name: 'December 2026' });
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));

    expect(next).not.toBeNull();
    expect(screen.getByRole('grid', { name: 'November 2026' })).toBeTruthy();
  });

  it('shows months side by side, the arrows at the two ends', () => {
    render(<Calendar.Root defaultMonth="2026-11" numberOfMonths={2} />);

    expect(screen.getAllByRole('grid').map((grid) => grid.getAttribute('aria-label'))).toEqual([
      'November 2026',
      'December 2026',
    ]);
    expect(screen.getAllByRole('button', { name: /month/ })).toHaveLength(2);
  });

  it('heads each week with its number', () => {
    render(<Calendar.Root defaultMonth="2026-11" weekStart={1} weekNumbers />);

    expect(screen.getByRole('rowheader', { name: 'Week 48' })).toBeTruthy();
  });

  it('reads a day hint out with its date', () => {
    render(<Calendar.Root defaultMonth="2026-11" dayHint={() => '$100'} />);

    expect(day('Thursday, November 12, 2026, $100')).toBeTruthy();
  });
});
