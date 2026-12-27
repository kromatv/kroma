import { type RefObject, useEffect, useState } from 'react';
import type { Frameloop } from './canvas';
import type { StageProps } from './stage.component';

const LESS_MOTION = '(prefers-reduced-motion: reduce)';

function useOnScreen(box: RefObject<HTMLElement | null>): boolean {
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const observer = new IntersectionObserver((seen) => {
      setOnScreen(seen.every(({ isIntersecting }) => isIntersecting));
    });
    if (box.current) {
      observer.observe(box.current);
    }
    return () => observer.disconnect();
  }, [box]);
  return onScreen;
}

function useLessMotion(): boolean {
  const [less, setLess] = useState(false);
  useEffect(() => {
    const query = matchMedia(LESS_MOTION);
    const read = () => setLess(query.matches);
    read();
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);
  return less;
}

/** How often a stage in this box is drawn. */
export function useFrameloop(
  box: RefObject<HTMLElement | null>,
  { paused }: Pick<StageProps, 'paused'> = {},
): Frameloop {
  const onScreen = useOnScreen(box);
  const still = useLessMotion();
  if (paused || !onScreen) {
    return 'never';
  }
  return still ? 'demand' : 'always';
}
