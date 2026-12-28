// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { type NodeBox, reportSizes, sizedBy } from './testing-sizes';

const boxes = new Map<Element, NodeBox>();

const running: (() => void)[] = [];

function measuring() {
  const end = sizedBy((node) => boxes.get(node));
  running.push(end);
  return end;
}

afterEach(() => {
  running.splice(0).forEach((end) => end());
  boxes.clear();
});

function watched() {
  const resized = vi.fn();
  const node = document.createElement('div');
  const watch = new ResizeObserver((entries) => resized(entries.map(({ target }) => target)));
  return { node, watch, resized };
}

describe('the sizes of a test file', () => {
  it('are read off a node and reported to what watches it', () => {
    measuring();
    const { node, watch, resized } = watched();
    boxes.set(node, { width: 200, top: 40 });

    watch.observe(node);

    expect([node.offsetWidth, node.offsetHeight, node.offsetTop]).toEqual([200, 0, 40]);
    expect(resized.mock.calls).toEqual([[[node]]]);
  });

  it('are reported once they are known, and to no one who stopped watching', () => {
    measuring();
    const [kept, left, closed] = [watched(), watched(), watched()];
    for (const { watch, node } of [kept, left, closed]) {
      watch.observe(node);
      boxes.set(node, { height: 10 });
    }
    left.watch.unobserve(left.node);
    closed.watch.disconnect();

    reportSizes();

    expect(kept.resized.mock.calls).toEqual([[[kept.node]]]);
    expect(left.resized).not.toHaveBeenCalled();
    expect(closed.resized).not.toHaveBeenCalled();
  });

  it('end with the file, even for an observer that outlives it', () => {
    const end = measuring();
    const { node, watch, resized } = watched();
    boxes.set(node, { width: 200 });

    end();
    watch.observe(node);

    expect(resized).not.toHaveBeenCalled();
    expect(node.offsetWidth).toBe(0);
    expect('ResizeObserver' in window).toBe(false);
  });

  it('reach an observer built before the modules were loaded again', async () => {
    const end = measuring();
    const { node, watch, resized } = watched();
    end();
    boxes.set(node, { width: 200 });

    vi.resetModules();
    const again = await import('./testing-sizes');
    running.push(again.sizedBy((asked) => boxes.get(asked)));
    watch.observe(node);

    expect(resized.mock.calls).toEqual([[[node]]]);
  });
});
