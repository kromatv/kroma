// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDoor } from './use-door.hook';
import { watchByHand } from './watcher.fixture';

function Door() {
  const { target, door, choose } = useDoor<HTMLOutputElement>();
  return (
    <>
      <output ref={target}>{door}</output>
      <button type="button" onClick={() => choose('shut')}>
        shut it
      </button>
      <button type="button" onClick={() => choose('open')}>
        open it
      </button>
    </>
  );
}

const shown = () => screen.getByRole('status').textContent;

const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useDoor', () => {
  it('opens by itself, a moment after the reader has it in sight', () => {
    const { enter } = watchByHand();
    render(<Door />);
    wait(10_000);
    expect(shown()).toBe('shut');

    act(() => enter());
    wait(2_199);
    expect(shown()).toBe('shut');

    wait(1);
    expect(shown()).toBe('open');
  });

  it('opens at once for a reader who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { enter } = watchByHand();
    render(<Door />);

    act(() => enter());
    wait(0);

    expect(shown()).toBe('open');
  });

  it('stays the way the reader chose', () => {
    const { enter } = watchByHand();
    render(<Door />);
    act(() => enter());

    act(() => screen.getByText('shut it').click());
    wait(10_000);
    expect(shown()).toBe('shut');

    act(() => screen.getByText('open it').click());
    expect(shown()).toBe('open');
  });
});
