import { describe, expect, it, vi } from 'vitest';
import { createEdgeWatch } from './edge-watch';

const at = (offset: number) => ({ offset, viewport: 400, content: 2000 });

function edgeAt(first: number) {
  const place = { top: first };
  const onNear = vi.fn();
  const edges = createEdgeWatch();
  const stop = edges.watch({ current: null }, onNear);
  const check = (offset: number) => edges.check(at(offset), (_edge, placed) => placed(place.top));
  return { place, onNear, stop, check };
}

describe('createEdgeWatch', () => {
  it('answers half a viewport before the edge shows', () => {
    const { onNear, check } = edgeAt(1000);

    check(399);
    const early = onNear.mock.calls.length;
    check(400);

    expect(early).toBe(0);
    expect(onNear).toHaveBeenCalledOnce();
  });

  it('answers once for a place, and again when the edge has moved on', () => {
    const { place, onNear, check } = edgeAt(1000);

    check(500);
    check(600);
    const once = onNear.mock.calls.length;
    place.top = 1200;
    check(600);

    expect(once).toBe(1);
    expect(onNear).toHaveBeenCalledTimes(2);
  });

  it('says nothing more once it is stopped', () => {
    const { onNear, stop, check } = edgeAt(100);

    stop();
    check(0);

    expect(onNear).not.toHaveBeenCalled();
  });
});
