import { describe, expect, it, vi } from 'vitest';
import { moveRail, type RailMotion } from './move-rail';

function rail({ scoped }: Pick<RailMotion, 'scoped'>) {
  const scrollTo = vi.fn();
  const motion: RailMotion = {
    scoped,
    count: 20,
    pitch: 100,
    measured: { current: 400 },
    at: { current: 0 },
    scroller: { current: { scrollTo } },
    dir: 'ltr',
    setOffset: vi.fn(),
    grow: vi.fn(),
  };
  return { motion, scrollTo };
}

describe('moveRail', () => {
  it('translates the row under a D-pad, with no scroller to pan', () => {
    const { motion, scrollTo } = rail({ scoped: true });

    const moved = moveRail(motion, 300);

    expect(moved).toBe(300);
    expect(motion.at.current).toBe(300);
    expect(motion.setOffset).toHaveBeenCalledWith(300);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('pans the scroller under a pointer, which then owns the offset', () => {
    const { motion, scrollTo } = rail({ scoped: false });

    moveRail(motion, 300);

    expect(scrollTo).toHaveBeenCalledWith({ x: 300, animated: true });
    expect(motion.at.current).toBe(0);
  });

  it('holds the row between its start and its last screenful', () => {
    const { motion } = rail({ scoped: true });

    expect([moveRail(motion, -50), moveRail(motion, 9000)]).toEqual([0, 1600]);
  });

  it('mounts the tiles up to the far edge of where it lands, and a margin past them', () => {
    const { motion } = rail({ scoped: true });

    moveRail(motion, 300);

    expect(motion.grow).toHaveBeenCalledWith(9);
  });

  it('moves a pointer row whose scroller is not mounted without failing', () => {
    const { motion } = rail({ scoped: false });

    expect(moveRail({ ...motion, scroller: { current: null } }, 300)).toBe(300);
  });
});
