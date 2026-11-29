import { type Rect, SpatialNavigator } from '@kromatv/spatial-nav';
import { describe, expect, it } from 'vitest';

const TILE = 100;

function tablist(
  selected: { current: string },
  { spatial = false }: { spatial?: boolean } = {},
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
    nav.registerNode(id, {
      parent: 'tabs',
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
