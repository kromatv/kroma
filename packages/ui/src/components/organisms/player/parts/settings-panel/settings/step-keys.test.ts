import { describe, expect, it, vi } from 'vitest';
import { stepKeys } from './step-keys';

describe('stepKeys', () => {
  it.each([
    ['left', -1],
    ['right', 1],
  ] as const)('steps on %s and keeps the key', (direction, step) => {
    const onStep = vi.fn();

    const kept = stepKeys(onStep)(direction);

    expect(kept).toBe(true);
    expect(onStep.mock.calls).toEqual([[step]]);
  });

  it.each(['up', 'down'] as const)('leaves %s to the navigator', (direction) => {
    const onStep = vi.fn();

    const kept = stepKeys(onStep)(direction);

    expect(kept).toBe(false);
    expect(onStep).not.toHaveBeenCalled();
  });
});
