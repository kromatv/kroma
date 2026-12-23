import { describe, expect, it } from 'vitest';
import { Pointing } from './pointing';
import { FIELD_OF_VIEW, type Framings, shapeOf, stageView } from './stage-view';

const FRAMINGS: Framings = {
  wide: { across: 4, tall: 1, middle: 0.5 },
  tall: { across: 1, tall: 2, middle: 0.8, above: 0.2 },
};

const seenAt = (away: number) => 2 * away * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);

describe('shapeOf', () => {
  it('takes the picture of a phone for a tall one', () => {
    expect([shapeOf(0.7), shapeOf(1.2), shapeOf(2)]).toEqual(['tall', 'tall', 'wide']);
  });

  it('is wide from where a stage says so', () => {
    expect([shapeOf(0.7, 0.8), shapeOf(1.2, 0.8)]).toEqual(['tall', 'wide']);
  });
});

describe('stageView', () => {
  it('stands as far away as it needs to show all of the stage', () => {
    const wide = seenAt(stageView(FRAMINGS, 2, new Pointing()).from.length());
    const narrow = seenAt(stageView(FRAMINGS, 0.8, new Pointing()).from.length());

    expect(wide).toBeGreaterThan(2);
    expect(wide).toBeLessThan(2.1);
    expect(narrow).toBeGreaterThan(2);
  });

  it('looks at the middle of the picture, from a little above', () => {
    const { from, at } = stageView(FRAMINGS, 0.8, new Pointing());

    expect(at.toArray()).toEqual([0, 0.8, 0]);
    expect(from.y).toBeCloseTo(0.8 + 0.2 * from.z, 5);
  });

  it('moves aside with the stage when what matters is not in its middle', () => {
    const aside = { ...FRAMINGS, wideFrom: 0.5, wide: { ...FRAMINGS.wide, aside: -0.4 } };

    const { from, at } = stageView(aside, 0.8, new Pointing());
    const x = from.x;

    expect(at.x).toBe(-0.4);
    expect(x).toBeCloseTo(stageView(FRAMINGS, 0.8, new Pointing()).from.x - 0.4, 1);
  });

  it('comes down as the pointer goes up, and stays as far away', () => {
    const pointing = new Pointing();
    const before = stageView(FRAMINGS, 2, pointing).from.clone();
    pointing.point(1, 1);

    const { from } = stageView(FRAMINGS, 2, pointing.step(100));

    expect(before.y - from.y).toBeCloseTo(0.02 * before.z, 5);
    expect(from.z).toBe(before.z);
    expect(from.x).toBeGreaterThan(0.05 * from.z);
  });

  it('goes around the stage after the pointer', () => {
    const pointing = new Pointing();
    pointing.point(1, 0.5);
    const before = stageView(FRAMINGS, 2, pointing).from.x;

    const after = stageView(FRAMINGS, 2, pointing.step(1)).from.x;

    expect(after).toBeGreaterThan(before + 0.2);
  });
});
