// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createInputTestHost } from '#ui/testing-input';

import { Focusable } from './focusable.component';

const { render } = createInputTestHost();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function hold(ms: number) {
  const target = screen.getByRole('button', { name: 'Silo' });
  fireEvent.mouseDown(target, { button: 0, buttons: 1 });
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  fireEvent.mouseUp(target, { button: 0 });
  fireEvent.click(target);
}

function control() {
  const onPress = vi.fn();
  const onLongPress = vi.fn();
  render(
    <Focusable label="Silo" onPress={onPress} onLongPress={onLongPress} delayLongPress={150} />,
  );
  return { onPress, onLongPress };
}

describe('a finger held on a Focusable', () => {
  it('is a long press once held past its delay, and never a tap', () => {
    const { onPress, onLongPress } = control();

    hold(200);

    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('is a tap when it lifts before the delay', () => {
    const { onPress, onLongPress } = control();

    hold(60);

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onLongPress).not.toHaveBeenCalled();
  });
});
