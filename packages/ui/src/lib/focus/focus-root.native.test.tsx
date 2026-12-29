import { render } from '@testing-library/react';
import { Activity } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FocusRoot } from './focus-root.component';

const kept = (mode: 'visible' | 'hidden') => (
  <Activity mode={mode}>
    <FocusRoot>{null}</FocusRoot>
  </Activity>
);

const hosts = (root: HTMLElement) => root.querySelectorAll('[tabindex]').length;

function drawn(mode: 'visible' | 'hidden') {
  vi.useFakeTimers();
  const { container, rerender } = render(kept(mode));
  vi.advanceTimersToNextFrame();
  const requestTVFocus = vi.fn();
  Object.assign(container.querySelector('[tabindex]') ?? {}, { requestTVFocus });
  return { requestTVFocus, turn: (next: 'visible' | 'hidden') => rerender(kept(next)) };
}

describe('the screen root', () => {
  it('draws the key host that holds the platform focus', () => {
    const { container } = render(<FocusRoot>{null}</FocusRoot>);

    expect(hosts(container)).toBe(1);
  });

  it('draws none where it reuses the transport of another root', () => {
    const { container } = render(<FocusRoot bridge={false}>{null}</FocusRoot>);

    expect(hosts(container)).toBe(0);
  });

  it('takes the platform focus back when its screen is shown again, and once it is drawn', () => {
    const { requestTVFocus, turn } = drawn('visible');
    turn('hidden');
    vi.advanceTimersToNextFrame();
    const whileHidden = requestTVFocus.mock.calls.length;

    turn('visible');
    const atOnce = requestTVFocus.mock.calls.length;
    vi.advanceTimersToNextFrame();

    expect(whileHidden).toBe(0);
    expect(atOnce).toBe(1);
    expect(requestTVFocus).toHaveBeenCalledTimes(2);
  });

  it('takes it the first time a page drawn ahead is shown', () => {
    const { requestTVFocus, turn } = drawn('hidden');

    turn('visible');
    vi.advanceTimersToNextFrame();

    expect(requestTVFocus).toHaveBeenCalledTimes(2);
  });

  it('leaves the focus alone when another screen came meanwhile', () => {
    const { requestTVFocus, turn } = drawn('visible');
    turn('hidden');
    turn('visible');

    turn('hidden');
    vi.advanceTimersToNextFrame();

    expect(requestTVFocus).toHaveBeenCalledTimes(1);
  });
});
