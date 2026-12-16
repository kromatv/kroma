// @vitest-environment jsdom

import { cleanup, fireEvent } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { createInputTestHost } from '#ui/testing-input';
import { Rail, type RailOrientation } from './rail.component';

const { clearPressGuard, render } = createInputTestHost();

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  cleanup();
  clearPressGuard();
  vi.useRealTimers();
});

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

const TILES = [1, 2, 3, 4, 5].map((n) => (
  <Focusable key={n} label={`Slide ${n}`} autoFocus={n === 1} />
));

function Tiles({
  orientation,
  onValueChange,
}: Readonly<{ orientation?: RailOrientation; onValueChange: (next: number) => void }>) {
  return (
    <FocusScope>
      <Rail.Root orientation={orientation} onValueChange={onValueChange}>
        {TILES}
      </Rail.Root>
    </FocusScope>
  );
}

function List({ value, onValueChange }: Readonly<{ value?: number; onValueChange: () => void }>) {
  return (
    <Rail.Root inset={0} value={value} onValueChange={onValueChange}>
      <Rail.List pitch={100} height={100}>
        {TILES}
      </Rail.List>
    </Rail.Root>
  );
}

const scroller = () =>
  Array.from(document.querySelectorAll<HTMLElement>('div')).find(
    (node) => getComputedStyle(node).overflowX === 'auto',
  );

describe('the tile a rail is on', () => {
  it('follows the D-pad along a row', () => {
    const onValueChange = vi.fn();
    render(<Tiles onValueChange={onValueChange} />);

    press('ArrowRight');
    press('ArrowRight');

    expect(onValueChange.mock.lastCall?.[0]).toBe(2);
  });

  it('follows the D-pad down a vertical column', () => {
    const onValueChange = vi.fn();
    render(<Tiles orientation="vertical" onValueChange={onValueChange} />);

    press('ArrowDown');

    expect(onValueChange.mock.lastCall?.[0]).toBe(1);
  });

  it('is the first tile in view once a pointer scrolls a list', () => {
    const onValueChange = vi.fn();
    render(<List onValueChange={onValueChange} />);
    const row = scroller();

    act(() => {
      if (row) {
        row.scrollLeft = 300;
        fireEvent.scroll(row);
      }
    });

    expect(onValueChange.mock.lastCall?.[0]).toBe(3);
  });

  it('brings the tile it is given to the start of a list', () => {
    const view = render(<List value={0} onValueChange={vi.fn()} />);

    view.rerender(<List value={2} onValueChange={vi.fn()} />);

    expect(scroller()?.scrollLeft).toBe(200);
  });

  it('is not reported back when the caller is the one who moved it', () => {
    const onValueChange = vi.fn();
    const view = render(<List value={0} onValueChange={onValueChange} />);

    view.rerender(<List value={2} onValueChange={onValueChange} />);

    expect(onValueChange).not.toHaveBeenCalled();
  });
});
