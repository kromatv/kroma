import { describe, expect, it, vi } from 'vitest';
import { holdBackSlot, isNewestBackSlot, offerBack } from './back-order';

describe('the order Back is offered in', () => {
  it('makes the slot held last the newest', () => {
    const older = { onBack: vi.fn() };
    const newer = { onBack: vi.fn() };
    const releases = [holdBackSlot(older), holdBackSlot(newer)];

    const newest = [isNewestBackSlot(older), isNewestBackSlot(newer)];
    releases.forEach((release) => release());

    expect(newest).toEqual([false, true]);
  });

  it('lets a slot without a handler take Back', () => {
    const below = { onBack: vi.fn() };
    const releases = [holdBackSlot(below), holdBackSlot({ onBack: undefined })];

    const answer = offerBack();
    releases.forEach((release) => release());

    expect(answer).toBeUndefined();
    expect(below.onBack).not.toHaveBeenCalled();
  });

  it('leaves the others in place when a slot is released twice', () => {
    const kept = { onBack: vi.fn() };
    const gone = { onBack: vi.fn() };
    const keep = holdBackSlot(kept);
    const release = holdBackSlot(gone);
    release();

    release();
    const newest = isNewestBackSlot(kept);
    keep();

    expect(newest).toBe(true);
  });
});
