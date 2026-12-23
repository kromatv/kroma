import { useEffect, useRef, useState } from 'react';

const A_SCREEN_AWAY = { rootMargin: '100% 0px' };

/** Whether the element is less than a screen away, on either side. */
export function useNear<T extends HTMLElement>() {
  const target = useRef<T>(null);
  const [isNear, setIsNear] = useState(false);
  useEffect(() => {
    if (!target.current) {
      return undefined;
    }
    const watcher = new IntersectionObserver((entries) => {
      setIsNear(entries.at(-1)?.isIntersecting ?? false);
    }, A_SCREEN_AWAY);
    watcher.observe(target.current);
    return () => watcher.disconnect();
  }, []);
  return { target, isNear };
}
