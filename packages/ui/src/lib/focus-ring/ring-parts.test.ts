import { describe, expect, it, vi } from 'vitest';
import { createRingParts } from './ring-parts';

describe('the ring parts of a control', () => {
  it('hold the ring until the last one leaves', () => {
    const parts = createRingParts();
    const taken = [parts.taken()];

    const first = parts.claim();
    const second = parts.claim();
    first();
    taken.push(parts.taken());
    second();
    taken.push(parts.taken());

    expect(taken).toEqual([false, true, false]);
  });

  it('tell who listens of each part that comes or goes', () => {
    const parts = createRingParts();
    const changed = vi.fn();
    const stop = parts.subscribe(changed);

    const release = parts.claim();
    release();
    stop();
    parts.claim();

    expect(changed).toHaveBeenCalledTimes(2);
  });
});
