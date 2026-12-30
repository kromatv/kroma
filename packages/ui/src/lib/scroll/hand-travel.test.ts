// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useHandTravel } from './hand-travel.hook';

const ITEM = 100;
const VIEWPORT = 400;

const shows = (focused: number) => (offset: number) =>
  focused * ITEM >= offset && (focused + 1) * ITEM <= offset + VIEWPORT;

interface Focus {
  focused: number;
  asked?: number;
}

const START: Focus = { focused: 2 };

const strip = (onTake?: () => void) =>
  renderHook(
    ({ focused, asked }: Focus) => useHandTravel({ focused, asked, onTake, shows: shows(focused) }),
    { initialProps: START },
  );

const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));

beforeEach(() => {
  vi.useFakeTimers();
});

describe('useHandTravel', () => {
  it('leaves the strip to the focus until a hand takes it', () => {
    const { result } = strip();
    const before = result.current.offset;

    act(() => result.current.onTravel(1000));

    expect(before).toBeNull();
    expect(result.current.offset).toBe(1000);
  });

  it('stays at the start of the strip once a hand took it there', () => {
    const { result } = strip();

    act(() => result.current.onTravel(0));

    expect(result.current.offset).toBe(0);
  });

  it('stays while the focus does, and as it walks what is on screen', () => {
    const { result, rerender } = strip();
    act(() => result.current.onTravel(1000));
    act(() => void vi.advanceTimersByTime(200));
    press();

    const walked = [2, 10, 13].map((focused) => {
      rerender({ focused });
      return result.current.offset;
    });

    expect(walked).toEqual([1000, 1000, 1000]);
  });

  it('is given back as the focus goes to an item off screen, the one it came from too', () => {
    const { result, rerender } = strip();
    act(() => result.current.onTravel(1000));
    act(() => void vi.advanceTimersByTime(200));
    press();

    rerender({ focused: 10 });
    rerender({ focused: 2 });

    expect(result.current.offset).toBeNull();
  });

  it('is given back as the focus comes back to the item it was on, off screen', () => {
    const { result } = strip();
    act(() => result.current.onTravel(1000));
    act(() => void vi.advanceTimersByTime(200));
    press();

    act(() => result.current.onEnter());

    expect(result.current.offset).toBeNull();
  });

  it('waits for the hand to rest', () => {
    const { result, rerender } = strip();
    act(() => result.current.onTravel(1000));
    press();

    rerender({ focused: 5 });
    const moving = result.current.offset;
    act(() => void vi.advanceTimersByTime(200));

    expect(moving).toBe(1000);
    expect(result.current.offset).toBeNull();
  });

  it('says once that a hand takes it, until it has rested', () => {
    const onTake = vi.fn();
    const { result } = strip(onTake);
    act(() => result.current.onTravel(100));
    act(() => result.current.onTravel(200));
    const during = onTake.mock.calls.length;
    act(() => void vi.advanceTimersByTime(200));
    act(() => result.current.onTravel(300));

    expect([during, onTake.mock.calls.length]).toEqual([1, 2]);
  });

  it('is given back when asked to, the focus where it was', () => {
    const { result, rerender } = strip();
    act(() => result.current.onTravel(1000));

    rerender({ focused: 2, asked: 1 });
    const asked = result.current.offset;
    act(() => result.current.onTravel(300));
    act(() => result.current.release());

    expect(asked).toBeNull();
    expect(result.current.offset).toBeNull();
  });
});
