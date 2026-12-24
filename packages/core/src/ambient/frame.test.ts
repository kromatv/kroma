import { describe, expect, it } from 'vitest';
import { sameRect } from './frame';

const HERE = { x: 0.2, y: 0.3, w: 0.5, h: 0.4 };

describe('whether two pictures are the same', () => {
  it.each(['x', 'y', 'w', 'h'] as const)('looks at %s, to within a sampled line', (side) => {
    const moved = (by: number) => ({ ...HERE, [side]: HERE[side] + by });

    expect(sameRect(HERE, moved(0.004))).toBe(true);
    expect(sameRect(HERE, moved(0.01))).toBe(false);
    expect(sameRect(HERE, moved(-0.01))).toBe(false);
  });
});
