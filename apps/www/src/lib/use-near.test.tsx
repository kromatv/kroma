// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNear } from './use-near.hook';
import { watchByHand } from './watcher.fixture';

function Section() {
  const { target, isNear } = useNear<HTMLOutputElement>();
  return <output ref={target}>{isNear ? 'near' : 'far'}</output>;
}

function Nothing() {
  const { isNear } = useNear();
  return <output>{isNear ? 'near' : 'far'}</output>;
}

function scrollTo(screens: number, milliseconds = 1000) {
  vi.advanceTimersByTime(milliseconds);
  vi.stubGlobal('scrollY', screens * innerHeight);
  act(() => {
    dispatchEvent(new Event('scroll'));
  });
}

const shown = () => screen.getByRole('status').textContent;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useNear', () => {
  it('follows the element as it comes near and goes away', () => {
    const { enter, leave } = watchByHand();
    render(<Section />);
    expect(shown()).toBe('far');

    act(() => enter());
    expect(shown()).toBe('near');

    act(() => leave());
    expect(shown()).toBe('far');
  });

  it('comes near sooner than it goes, so that it does not start again and again', () => {
    const { enter, leave } = watchByHand();
    render(<Section />);
    act(() => enter('25% 0px 75%'));
    expect(shown()).toBe('far');

    act(() => enter('0px 0px 50%'));
    act(() => leave('0px 0px 50%'));
    expect(shown()).toBe('near');
    act(() => leave('25% 0px 75%'));

    expect(shown()).toBe('far');
  });

  it('looks above the screen once the reader goes back up', () => {
    const { enter, leave } = watchByHand();
    render(<Section />);
    scrollTo(2);
    scrollTo(1);

    act(() => enter('50% 0px 0px'));
    expect(shown()).toBe('near');
    act(() => leave('75% 0px 25%'));

    expect(shown()).toBe('far');
  });

  it('does not come near while the reader flies past', () => {
    const { enter } = watchByHand();
    render(<Section />);
    scrollTo(1);
    scrollTo(2, 100);
    act(() => enter());
    expect(shown()).toBe('far');

    act(() => {
      vi.advanceTimersByTime(120);
    });
    act(() => enter());

    expect(shown()).toBe('near');
  });

  it('stays far while there is no element to follow', () => {
    watchByHand();

    render(<Nothing />);

    expect(shown()).toBe('far');
  });
});
