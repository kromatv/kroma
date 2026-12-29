import { type Rect, SpatialNavigator } from '@kromatv/spatial-nav';
import { describe, expect, it } from 'vitest';

const TILE = 100;

interface Page {
  spatial?: boolean;
  /** Each tab stands in a slot of its own, as a rail lays its tiles. */
  slotted?: boolean;
}

function tablist(
  selected: { current: string },
  { spatial = false, slotted = false }: Page = {},
): SpatialNavigator {
  const nav = new SpatialNavigator();
  nav.registerNode('page', { orientation: 'vertical', spatial });
  nav.registerNode('above', {
    parent: 'page',
    focusable: true,
    rect: (): Rect => ({ x: 0, y: 0, width: TILE - 10, height: 50 }),
  });
  nav.registerNode('tabs', { parent: 'page', orientation: 'horizontal' });
  ['t0', 't1', 't2', 't3'].forEach((id, at) => {
    const parent = slotted ? `slot-${id}` : 'tabs';
    if (slotted) {
      nav.registerNode(parent, { parent: 'tabs', index: at });
    }
    nav.registerNode(id, {
      parent,
      focusable: true,
      preferred: () => selected.current === id,
      rect: (): Rect => ({ x: at * TILE, y: 100, width: TILE - 10, height: 50 }),
    });
  });
  return nav;
}

describe('a row with a preferred child', () => {
  it('is entered on that child rather than its first', () => {
    const nav = tablist({ current: 't2' });
    nav.focus('above');

    nav.handle('down');

    expect(nav.focusedId).toBe('t2');
  });

  it('is entered on that child under a page that chooses by place', () => {
    const nav = tablist({ current: 't3' }, { spatial: true });
    nav.focus('above');

    nav.handle('down');

    expect(nav.focusedId).toBe('t3');
  });

  it.each([{ spatial: false }, { spatial: true }])(
    'is entered on that child when each stands in a slot of its own (%o)',
    ({ spatial }) => {
      const nav = tablist({ current: 't2' }, { spatial, slotted: true });
      nav.focus('above');

      nav.handle('down');

      expect(nav.focusedId).toBe('t2');
    },
  );

  it('is entered on the child preferred now, not the one it was left on', () => {
    const selected = { current: 't1' };
    const nav = tablist(selected);
    nav.focus('t1');
    nav.handle('up');
    selected.current = 't3';

    nav.handle('down');

    expect(nav.focusedId).toBe('t3');
  });

  it('is walked past that child like any other once the focus is inside', () => {
    const nav = tablist({ current: 't2' });
    nav.focus('t2');

    nav.handle('left');

    expect(nav.focusedId).toBe('t1');
  });

  it('is entered on its first child when none is preferred', () => {
    const nav = tablist({ current: 'none' });
    nav.focus('above');

    nav.handle('down');

    expect(nav.focusedId).toBe('t0');
  });
});

function beside(items: readonly string[]) {
  const nav = new SpatialNavigator();
  nav.registerNode('page', { orientation: 'vertical' });
  nav.registerNode('above', { parent: 'page', focusable: true });
  nav.registerNode('row', { parent: 'page', orientation: 'horizontal' });
  nav.registerNode('index', { parent: 'row', orientation: 'vertical' });
  nav.registerNode('one', { parent: 'index', focusable: true });
  nav.registerNode('list', { parent: 'row', orientation: 'vertical', preferred: () => true });
  for (const id of items) {
    nav.registerNode(id, { parent: 'list', focusable: true, preferred: () => id === 'b' });
  }
  nav.focus('above');
  return nav;
}

describe('a page with a preferred list beside its index', () => {
  it('is entered in the list, on what the list prefers', () => {
    const nav = beside(['a', 'b']);

    nav.handle('down');

    expect(nav.focusedId).toBe('b');
  });

  it('is entered on the index while the list is empty', () => {
    const nav = beside([]);

    nav.handle('down');

    expect(nav.focusedId).toBe('one');
  });
});
