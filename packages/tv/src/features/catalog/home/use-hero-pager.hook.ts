import { type PreviewClipProps, useReducedMotion } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';

export const HERO_DWELL_MS = 10_000;

export interface HeroPager {
  index: number;
  page: (by: 1 | -1) => void;
  turnTo: (index: number) => void;
  touch: () => void;
  /** What the clip of the entry tells: the entry stays as long as it plays, and gives way as it
   *  ends. */
  clip: Pick<PreviewClipProps, 'onShow' | 'onEnd'>;
}

interface HeroPagerOptions {
  count: number;
  held: boolean;
}

interface Position {
  index: number;
}

const shownOf = ({ index }: Position, count: number) => (index < count ? index : 0);

const after = (position: Position, count: number): Position => ({
  index: shownOf({ index: shownOf(position, count) + 1 }, count),
});

/** Which of `count` hero entries is shown. It moves on by itself after a dwell
 * with no `touch`, only while `held`, never while a clip plays nor under
 * reduced motion, and stops for good once `page` or `turnTo` was called. */
export function useHeroPager({ count, held }: HeroPagerOptions): HeroPager {
  const reducedMotion = useReducedMotion();
  const [position, setPosition] = useState<Position>({ index: 0 });
  const [pagedByHand, setPagedByHand] = useState(false);
  const [filming, setFilming] = useState(false);
  const index = shownOf(position, count);
  const free = held && !pagedByHand && !reducedMotion && count > 1;
  const playing = free && !filming;

  useEffect(() => {
    if (!playing) {
      return undefined;
    }
    const dwell = setTimeout(() => setPosition(after(position, count)), HERO_DWELL_MS);
    return () => clearTimeout(dwell);
  }, [playing, position, count]);

  const turnTo = (to: number) => {
    setPagedByHand(true);
    setPosition({ index: to });
  };
  const page = (by: 1 | -1) => turnTo((index + by + count) % count);
  const touch = () => setPosition((at) => ({ index: at.index }));
  const onEnd = () => (free ? setPosition(after(position, count)) : undefined);

  return { index, page, turnTo, touch, clip: { onShow: setFilming, onEnd } };
}
