import { sharedStyle, useStyleScope } from '#ui/core';
import { useTowardsEnd } from '../language/direction';
import { ease } from './ease';
import type { FlipMotion } from './flip-motion.hook';

/** Flips with CSS transitions on opacity and transform. */
export function useFlipMotion(on: boolean, travel: number, durationMs: number): FlipMotion {
  const scope = useStyleScope();
  const timing = { transitionDuration: `${durationMs}ms`, transitionTimingFunction: ease.out.css };
  const forward = useTowardsEnd(travel);
  const x = on ? forward : 0;
  return {
    fill: sharedStyle(
      `flip:fill:${durationMs}:${on}`,
      { ...timing, transitionProperty: 'opacity', opacity: on ? 1 : 0 },
      scope,
    ),
    slide: sharedStyle(
      `flip:slide:${durationMs}:${x}`,
      { ...timing, transitionProperty: 'transform', transform: [{ translateX: x }] },
      scope,
    ),
  };
}
