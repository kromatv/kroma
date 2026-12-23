// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { exampleWords } from '#site/lib/developers/example';
import { m } from '#site/paraglide/messages';
import { PlaygroundSection } from './playground.component';

const open = (view: string) => fireEvent.click(screen.getByRole('tab', { name: view }));
const remove = () => screen.queryAllByRole('button', { name: exampleWords('page.remove') });
const row = () => within(screen.getByRole('list')).getAllByRole('listitem').length;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

afterEach(cleanup);

describe('PlaygroundSection', () => {
  it('keeps the film on screen, says so, and lists it on the page', () => {
    render(<PlaygroundSection />);

    press('Charge');
    press(exampleWords('actions.keep'));

    expect(screen.getByRole('status').textContent).toBe('Charge is kept for tonight');
    expect(screen.getByText('/keep')).toBeDefined();

    open(m.dev_view_page());

    expect(screen.getByRole('status').textContent).toBe('');
    expect(screen.getByText('Charge')).toBeDefined();
  });

  it('empties the page film by film, and then has nothing to pick', () => {
    render(<PlaygroundSection />);
    open(m.dev_view_page());

    const canPick = () =>
      !screen.getByRole('button', { name: exampleWords('page.pick') }).hasAttribute('disabled');
    for (let left = remove(); left[0]; left = remove()) {
      expect(canPick()).toBe(true);
      fireEvent.click(left[0]);
    }

    expect(canPick()).toBe(false);
    expect(screen.getByText(exampleWords('page.empty'))).toBeDefined();
    open(m.dev_view_notice());
    expect(screen.getByText(m.dev_app_no_notice())).toBeDefined();
    expect(canPick()).toBe(false);
  });

  it('tells everyone which film was picked, and rings until it is read', () => {
    render(<PlaygroundSection />);
    open(m.dev_view_page());

    press(exampleWords('page.pick'));

    expect(screen.getByText(/^Tonight: /)).toBeDefined();
    const bell = screen.getByRole('button', { name: 'Notifications' });
    expect(bell.className).not.toContain('rings');
    open(m.dev_view_row());
    expect(bell.className).toContain('rings');
    fireEvent.click(bell);
    expect(screen.getByText(/^Tonight: /)).toBeDefined();
  });

  it('lengthens the evening from the settings, and the row follows', () => {
    render(<PlaygroundSection />);
    open(m.dev_view_settings());
    const before = row();

    press(m.dev_app_more());

    expect(row()).toBeGreaterThan(before);
    press(m.dev_app_less());
    expect(row()).toBe(before);
  });

  it('stops at the shortest and the longest evening', () => {
    render(<PlaygroundSection />);
    open(m.dev_view_settings());
    const isOff = (name: string) => screen.getByRole('button', { name }).hasAttribute('disabled');
    expect([isOff(m.dev_app_less()), isOff(m.dev_app_more())]).toEqual([false, false]);

    press(m.dev_app_less());
    expect([isOff(m.dev_app_less()), isOff(m.dev_app_more())]).toEqual([true, false]);

    press(m.dev_app_more());
    press(m.dev_app_more());
    press(m.dev_app_more());
    expect([isOff(m.dev_app_less()), isOff(m.dev_app_more())]).toEqual([false, true]);
  });

  it('marks the film that is open, and says what to press on each view', () => {
    render(<PlaygroundSection />);
    const chosen = () =>
      screen.getAllByRole('button', { pressed: true }).map((film) => film.ariaLabel);
    const before = chosen();

    press('Charge');

    expect(before).toHaveLength(1);
    expect(chosen()).toEqual(['Charge']);
    open(m.dev_view_settings());
    expect(screen.getByText(m.dev_hint_settings())).toBeDefined();
  });
});
