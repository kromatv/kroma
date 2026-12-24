import { type Direction, type Rect, SpatialNavigator } from '@kromatv/spatial-nav';
import { describe, expect, it } from 'vitest';

type Span = readonly [start: number, size: number];

const FROM: Span = [100, 100];

const AXES = [
  {
    direction: 'down',
    page: 'vertical',
    rail: 'horizontal',
    rect: ([x, width]: Span): Rect => ({ x, width, y: 0, height: 10 }),
  },
  {
    direction: 'right',
    page: 'horizontal',
    rail: 'vertical',
    rect: ([y, height]: Span): Rect => ({ y, height, x: 0, width: 10 }),
  },
] as const satisfies readonly { direction: Direction; [key: string]: unknown }[];

type Rail = Record<string, Span | null>;

function landing(axis: (typeof AXES)[number], from: Span | null, rails: readonly Rail[]) {
  const nav = new SpatialNavigator();
  nav.registerNode('page', { orientation: axis.page, spatial: true });
  [{ from }, ...rails].forEach((rail, at) => {
    nav.registerNode(`rail${at}`, { parent: 'page', orientation: axis.rail });
    for (const [id, span] of Object.entries(rail)) {
      const rect = span === null ? undefined : () => axis.rect(span);
      nav.registerNode(id, { parent: `rail${at}`, focusable: true, rect });
    }
  });
  nav.focus('from');
  nav.handle(axis.direction);
  return nav.focusedId;
}

describe.each(AXES)('the nearest tile of a move $direction', (axis) => {
  it('is the one facing the tile it leaves, however far its centre is', () => {
    const facing: Span = [0, 101];
    const beside: Span = [210, 20];

    expect(landing(axis, FROM, [{ facing, beside }])).toBe('facing');
    expect(landing(axis, FROM, [{ beside, facing }])).toBe('facing');
  });

  it('is the one whose centre is closest among several that face it', () => {
    const near: Span = [120, 100];
    const far: Span = [60, 100];

    expect(landing(axis, FROM, [{ near, far }])).toBe('near');
    expect(landing(axis, FROM, [{ far, near }])).toBe('near');
  });

  it('is measured from the middle of a tile, not from its edge', () => {
    const wide: Span = [0, 260];
    const narrow: Span = [140, 100];

    expect(landing(axis, FROM, [{ narrow, wide }])).toBe('wide');
  });

  it('is the one with the smaller gap when none faces it, on either side', () => {
    expect(landing(axis, FROM, [{ before: [50, 30], after: [215, 200] }])).toBe('after');
    expect(landing(axis, FROM, [{ after: [212, 4], before: [0, 90] }])).toBe('before');
  });

  it('is the first of two that are as close', () => {
    expect(landing(axis, FROM, [{ first: [60, 100], second: [140, 100] }])).toBe('first');
  });

  it('skips a tile that has no place on screen', () => {
    expect(landing(axis, FROM, [{ nowhere: null, placed: [900, 10] }])).toBe('placed');
  });

  it('is looked for past a rail that holds nothing', () => {
    expect(landing(axis, FROM, [{}, { away: [500, 100], under: [100, 100] }])).toBe('under');
  });

  it('is never looked for past the next rail that holds one', () => {
    expect(
      landing(axis, FROM, [{ only: [500, 100] }, { under: [100, 100], next: [200, 100] }]),
    ).toBe('only');
  });

  it('gives way to the order of the tree when the tile it leaves has no place', () => {
    expect(landing(axis, null, [{ first: [500, 100], under: [100, 100] }])).toBe('first');
  });
});

/** Two blocks one under the other, each of two lines of three tiles named by
 *  block, line and column. */
function blocks(tile = 100) {
  const nav = new SpatialNavigator();
  nav.registerNode('page', { orientation: 'vertical', spatial: true });
  for (const [at, block] of ['a', 'b'].entries()) {
    nav.registerNode(block, { parent: 'page', orientation: 'vertical', alignInGrid: true });
    for (const line of [1, 2]) {
      nav.registerNode(`${block}${line}`, { parent: block, orientation: 'horizontal' });
      for (const column of [1, 2, 3]) {
        const rect = {
          x: column * tile,
          y: (at * 2 + line) * tile,
          width: tile,
          height: tile,
        };
        nav.registerNode(`${block}${line}${column}`, {
          parent: `${block}${line}`,
          focusable: true,
          rect: () => rect,
        });
      }
    }
  }
  return nav;
}

describe('a block of several lines', () => {
  it('is entered on its first line from above', () => {
    const nav = blocks();
    nav.focus('a22');

    nav.handle('down');

    expect(nav.focusedId).toBe('b12');
  });

  it('is entered on its last line from below', () => {
    const nav = blocks();
    nav.focus('b13');

    nav.handle('up');

    expect(nav.focusedId).toBe('a23');
  });

  it('is entered on its first tile while nothing is laid out', () => {
    const nav = blocks(0);
    nav.focus('a22');

    nav.handle('down');

    expect(nav.focusedId).toBe('b11');
  });
});
