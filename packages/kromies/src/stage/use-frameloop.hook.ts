import { type RefObject, useEffect, useState } from 'react';

const LESS_MOTION = '(prefers-reduced-motion: reduce)';

function useOnScreen(box: RefObject<HTMLElement | null>): boolean {
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setOnScreen(entry?.isIntersecting ?? true);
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

/** Every frame, one frame when something changes, or none at all. */
export function useFrameloop(box: RefObject<HTMLElement | null>): 'always' | 'demand' | 'never' {
  const onScreen = useOnScreen(box);
  const still = useLessMotion();
  if (!onScreen) {
    return 'never';
  }
  return still ? 'demand' : 'always';
}
