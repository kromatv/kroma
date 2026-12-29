import { describe, expect, it, vi } from 'vitest';
import { createPageTurns } from './page-turns';

const LEAD = 160;

function pageOf(...heights: number[]) {
  const turns = createPageTurns({ lead: LEAD });
  heights.forEach((height, at) => turns.measure(at, height));
  return turns;
}

const shown = (turns: ReturnType<typeof pageOf>) => [0, 1, 2, 3, 4].filter(turns.inView);

describe('the rows a television shows of a page', () => {
  it('are the first ones, down to its bottom edge, at the start', () => {
    const page = pageOf(700, 380, 380, 380, 380);

    expect(shown(page)).toEqual([0, 1]);
  });

  it('are the one in focus and what is under it, further down', () => {
    const page = pageOf(700, 380, 380, 380, 380);

    page.reach(2);

    expect(shown(page)).toEqual([2, 3, 4]);
  });

  it('are guessed from an ordinary height for a page never drawn', () => {
    expect(shown(createPageTurns({ lead: LEAD }))).toEqual([0, 1, 2]);
  });

  it('are the first one alone for a page told that it fills the screen', () => {
    expect(shown(createPageTurns({ lead: LEAD, opening: 1080 }))).toEqual([0]);
  });

  it('go by the height the first row turns out to have', () => {
    const page = createPageTurns({ lead: LEAD, opening: 1080 });

    page.measure(0, 500);

    expect(shown(page)).toEqual([0, 1, 2]);
  });
});

describe('the rows out of view', () => {
  it('are drawn from the nearest one, up before down', () => {
    const page = pageOf(700, 380, 380, 380, 380);

    page.reach(2);

    const inTurn = [0, 1, 3, 4].sort((one, other) => page.turnOf(one) - page.turnOf(other));
    expect(inTurn).toEqual([1, 3, 0, 4]);
  });

  it('keep the height they had', () => {
    const page = pageOf(700, 380);

    expect(page.heightOf(1)).toBe(380);
    expect(page.heightOf(2)).toBe(0);
  });

  it('hear that the focus has moved, until they stop listening', () => {
    const page = pageOf(700);
    const heard = vi.fn();
    const drop = page.onReach(heard);

    page.reach(1);
    drop();
    page.reach(2);

    expect(heard).toHaveBeenCalledTimes(1);
  });
});
