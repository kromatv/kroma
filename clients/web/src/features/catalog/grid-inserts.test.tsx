import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GridInserts } from '#web/features/catalog/grid-inserts.component';
import { type GridInsert, useGridBreaks } from '#web/features/catalog/use-grid-breaks.hook';

const PITCH = 300;

const resizes: Array<() => void> = [];

class FakeResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();

  constructor(fire: () => void) {
    resizes.push(fire);
  }
}

let height = 500;
let bottom = 900;

beforeEach(() => {
  resizes.length = 0;
  height = 500;
  bottom = 900;
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => height);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() =>
    DOMRect.fromRect({ y: bottom - height, height }),
  );
  vi.spyOn(window, 'scrollBy').mockReturnValue(undefined);
});

const INSERTS: GridInsert[] = [
  { key: 'a', row: 2, node: <p>first</p> },
  { key: 'b', row: 10, node: <p>second</p> },
];

function Grid({ from = 0, to = 10 }: Readonly<{ from?: number; to?: number }>) {
  const { breaks, onHeight } = useGridBreaks(INSERTS, PITCH);
  return (
    <div data-testid="grid" data-breaks={JSON.stringify(breaks)}>
      <GridInserts
        inserts={INSERTS}
        breaks={breaks}
        onHeight={onHeight}
        shape={{ pitch: PITCH }}
        shown={{ first: from, reach: to }}
      />
    </div>
  );
}

const breaksOf = () => JSON.parse(screen.getByTestId('grid').dataset.breaks ?? '[]');

const topOf = (text: string) => screen.getByText(text).parentElement?.style.top;

describe('what is laid across a grid', () => {
  it('opens a break as tall as each insert measures before paint', () => {
    render(<Grid />);

    expect(breaksOf()).toEqual([
      { at: 2, height: 500 },
      { at: 10, height: 500 },
    ]);
  });

  it('stands under the rows and the inserts above it', () => {
    render(<Grid />);

    expect([topOf('first'), topOf('second')]).toEqual(['600px', '3500px']);
  });

  it('moves down with an insert above it that grows', () => {
    render(<Grid />);

    height = 700;
    act(() => resizes[0]?.());

    expect(breaksOf()[0]).toEqual({ at: 2, height: 700 });
    expect(topOf('second')).toBe('3700px');
  });

  it('is drawn once the reader comes near it, a row tall until then', () => {
    const { rerender } = render(<Grid to={5} />);
    const far = [screen.queryByText('second'), breaksOf()[1]];

    rerender(<Grid from={6} to={12} />);

    expect(far).toEqual([null, { at: 10, height: PITCH }]);
    expect(screen.getByText('second')).toBeTruthy();
    expect(breaksOf()[1]).toEqual({ at: 10, height: 500 });
  });

  it('stays drawn when the reader goes away from it', () => {
    const { rerender } = render(<Grid to={5} />);

    rerender(<Grid from={20} to={30} />);

    expect(screen.getByText('first')).toBeTruthy();
  });

  it('is as tall as it last stood when the page opens again', () => {
    const { unmount } = render(<Grid />);
    unmount();

    render(<Grid to={5} />);

    expect(screen.queryByText('second')).toBeNull();
    expect(breaksOf()[1]).toEqual({ at: 10, height: 500 });
  });

  it('keeps what the reader looks at still when it grows above them', () => {
    bottom = 0;

    render(<Grid to={5} />);

    expect(window.scrollBy).toHaveBeenCalledExactlyOnceWith(0, 200);
  });

  it('leaves the page where it is when it grows under what they look at', () => {
    render(<Grid to={5} />);

    expect(window.scrollBy).not.toHaveBeenCalled();
  });
});
