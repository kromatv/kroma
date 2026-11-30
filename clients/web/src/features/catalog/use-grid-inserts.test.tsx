// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type GridInsert, useGridInserts } from '#web/features/catalog/use-grid-inserts.hook';

const PITCH = 300;

const resizes: Array<() => void> = [];

class FakeResizeObserver {
  observe = vi.fn();
  disconnect = vi.fn();

  constructor(fire: () => void) {
    resizes.push(fire);
  }
}

let height = 500;

beforeEach(() => {
  resizes.length = 0;
  height = 500;
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => height);
});

afterEach(() => {
  cleanup();
});

function Grid({ inserts }: Readonly<{ inserts: readonly GridInsert[] }>) {
  const { breaks, laid } = useGridInserts(inserts, PITCH);
  return (
    <div data-testid="grid" data-breaks={JSON.stringify(breaks)}>
      {laid}
    </div>
  );
}

const inserts: GridInsert[] = [
  { key: 'a', row: 2, node: <p>first</p> },
  { key: 'b', row: 10, node: <p>second</p> },
];

const breaksOf = () => JSON.parse(screen.getByTestId('grid').dataset.breaks ?? '[]');

const topOf = (text: string) => screen.getByText(text).parentElement?.style.top;

describe('useGridInserts', () => {
  it('opens a break as tall as each insert measures before paint', () => {
    render(<Grid inserts={inserts} />);

    expect(breaksOf()).toEqual([
      { at: 2, height: 500 },
      { at: 10, height: 500 },
    ]);
  });

  it('places each insert under the rows and the inserts above it', () => {
    render(<Grid inserts={inserts} />);

    expect([topOf('first'), topOf('second')]).toEqual(['600px', '3500px']);
  });

  it('moves the inserts under one that grows', () => {
    render(<Grid inserts={inserts} />);

    height = 700;
    act(() => resizes[0]?.());

    expect(breaksOf()[0]).toEqual({ at: 2, height: 700 });
    expect(topOf('second')).toBe('3700px');
  });
});
