import { type RefObject, useEffect, useState } from 'react';
import { dockTop } from '#web/features/catalog/browse/docked-bar';
import { measureOnScroll } from '#web/features/catalog/measure-on-scroll';

/** True once a `position: sticky` element has docked at its `top` offset. */
export function useStuck(bar: RefObject<HTMLElement | null>): boolean {
  const [stuck, setStuck] = useState(false);
  useEffect(
    () =>
      measureOnScroll(() => {
        const el = bar.current;
        if (el) {
          setStuck(el.getBoundingClientRect().top <= dockTop(el) + 1);
        }
      }),
    [bar],
  );
  return stuck;
}
