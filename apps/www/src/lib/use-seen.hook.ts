import { useEffect, useRef, useState } from 'react';

const THIRD = { threshold: 0.35 };

/** Whether a third of the element has been on screen once. */
export function useSeen<T extends HTMLElement>() {
  const target = useRef<T>(null);
  const [isSeen, setIsSeen] = useState(false);
  useEffect(() => {
    if (!target.current) {
      return undefined;
    }
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some(({ isIntersecting }) => isIntersecting)) {
        setIsSeen(true);
        watcher.disconnect();
      }
    }, THIRD);
    watcher.observe(target.current);
    return () => watcher.disconnect();
  }, []);
  return { target, isSeen };
}
