// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setEngine } from '../engine/engine';
import { type Live, liveState, setLive } from '../live';
import { testEngine } from '../testing';
import { LivePanel } from './live-panel.component';

const OFF: Live = { keys: false, outline: 'off', locale: null };

function shown(live: Live = OFF) {
  setLive(live);
  const onSession = vi.fn();
  render(<LivePanel live={live} editor="code" onSession={onSession} />);
  return onSession;
}

function choose(picker: RegExp, option: string): void {
  fireEvent.click(screen.getByRole('combobox', { name: picker }));
  fireEvent.click(screen.getByRole('option', { name: option }));
}

beforeEach(() => {
  setEngine(testEngine());
});

afterEach(() => {
  cleanup();
  setLive(OFF);
  setEngine(null);
});

describe('the panel over what the tools do to the page', () => {
  it('turns the keys and the outline on for the page', () => {
    shown();

    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(screen.getByText('All text'));

    expect(liveState()).toEqual({ keys: true, outline: 'all', locale: null });
  });

  it('renders the page in another language', () => {
    shown();

    choose(/^Locale/, 'English');

    expect(liveState().locale).toBe('en');
  });

  it('gives the page back its own language when that is the one picked', () => {
    shown({ ...OFF, locale: 'en' });

    choose(/^Locale/, 'French');

    expect(liveState().locale).toBeNull();
  });

  it.each([
    ['nothing', OFF, true],
    ['the keys', { ...OFF, keys: true }, false],
    ['the outline', { ...OFF, outline: 'all' as const }, false],
    ['another language', { ...OFF, locale: 'en' }, false],
  ])('has something to reset while %s is on: not %s', (_what, live, disabled) => {
    shown(live);

    const reset = screen.getByRole('button', { name: 'Reset' });

    expect(reset.getAttribute('aria-disabled') === 'true').toBe(disabled);
  });

  it('keeps the editor chosen and the panel closed for this tab, not for the page', () => {
    const onSession = shown();
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));

    choose(/^Editor/, 'Automatic');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onSession.mock.calls).toEqual([[{ editor: null }], [{ open: false }]]);
    expect(liveState()).toEqual(OFF);
  });
});
