// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tileColumns } from '#web/shared/lib/tile-layout';

const ROOM = 900;

vi.mock('#web/features/catalog/virtual-tile-grid.component', () => ({ useRoom: () => ROOM }));

const { SplitGrid } = await import('#web/features/catalog/split-grid.component');

afterEach(() => {
  cleanup();
});

function mount(count: number) {
  const view = Array.from({ length: count }, (_, n) => `t${n}`);
  render(
    <SplitGrid
      view={view}
      renderGrid={(part) => (
        <ul>
          {part.map((id) => (
            <li key={id}>{id}</li>
          ))}
        </ul>
      )}
      insert={<aside aria-label="Spotlight" />}
    />,
  );
  return screen.getAllByRole('list').map((list) => list.children.length);
}

describe('SplitGrid', () => {
  it('lays its insert across the grid after the first two rows', () => {
    const columns = tileColumns(ROOM);

    const runs = mount(columns * 5);

    expect(runs).toEqual([columns * 2, columns * 3]);
    expect(screen.getByRole('complementary', { name: 'Spotlight' })).not.toBeNull();
  });

  it('lays its insert under a grid of two rows or fewer', () => {
    const columns = tileColumns(ROOM);

    const runs = mount(columns + 1);

    expect(runs).toEqual([columns + 1, 0]);
  });
});
