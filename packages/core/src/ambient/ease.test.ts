import { describe, expect, it } from 'vitest';
import { easeColors } from './ease';

const RED = [1, 0, 0] as const;
const BLUE = [0, 0, 1] as const;

const blueAfterOneStep = (intensity: 'subtle' | 'intense') =>
  easeColors([RED], [BLUE], { elapsedMs: 40, intensity })[0]?.[2] ?? 0;

describe('easeColors', () => {
  it('takes the new colours as they are when there is nothing to ease from', () => {
    expect(easeColors(null, [RED], { elapsedMs: 40, intensity: 'subtle' })).toEqual([RED]);
  });

  it('moves part of the way in one step', () => {
    const [eased] = easeColors([RED], [BLUE], { elapsedMs: 40, intensity: 'moderate' });

    expect(eased?.[2]).toBeGreaterThan(0);
    expect(eased?.[2]).toBeLessThan(0.5);
  });

  it('follows faster the more intense it is', () => {
    expect(blueAfterOneStep('intense')).toBeGreaterThan(blueAfterOneStep('subtle'));
  });

  it('lands in the same place in one long step as in many short ones', () => {
    let many = easeColors([RED], [BLUE], { elapsedMs: 0, intensity: 'high' });
    for (let i = 0; i < 10; i += 1) {
      many = easeColors(many, [BLUE], { elapsedMs: 20, intensity: 'high' });
    }

    const once = easeColors([RED], [BLUE], { elapsedMs: 200, intensity: 'high' });

    expect(many[0]?.[2]).toBeCloseTo(once[0]?.[2] ?? 0, 6);
  });

  it('dims faster than it brightens', () => {
    const [dimmed] = easeColors([[1, 1, 1]], [[0, 0, 0]], {
      elapsedMs: 100,
      intensity: 'moderate',
    });
    const [lit] = easeColors([[0, 0, 0]], [[1, 1, 1]], { elapsedMs: 100, intensity: 'moderate' });

    expect(1 - (dimmed?.[0] ?? 1)).toBeGreaterThan(lit?.[0] ?? 0);
  });

  it('starts over when the zones change', () => {
    expect(easeColors([RED], [BLUE, BLUE], { elapsedMs: 10, intensity: 'subtle' })).toEqual([
      BLUE,
      BLUE,
    ]);
  });

  it('moves every channel by the same share', () => {
    const [eased = []] = easeColors([[0.2, 0.4, 0.6]], [[0.6, 0.2, 0.9]], {
      elapsedMs: 40,
      intensity: 'high',
    });
    const [r = 0, g = 0, b = 0] = eased;
    const share = (r - 0.2) / 0.4;

    expect(share).toBeGreaterThan(0);
    expect((g - 0.4) / -0.2).toBeCloseTo(share);
    expect((b - 0.6) / 0.3).toBeCloseTo(share);
  });
});
