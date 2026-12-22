import { useEffect, useRef, useState } from 'react';

const MIDDLE = { rootMargin: '-50% 0px -50% 0px' };

/** Which child of the list crosses the middle of the window. */
export function useActive<T extends HTMLElement>() {
  const list = useRef<T>(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const items = [...(list.current?.children ?? [])];
    const seen = new IntersectionObserver((entries) => {
      const entered = entries.find(({ isIntersecting }) => isIntersecting);
      if (entered) {
        setActive(items.indexOf(entered.target));
      }
    }, MIDDLE);
    for (const item of items) {
      seen.observe(item);
    }
    return () => seen.disconnect();
  }, []);
  return { list, active };
}
