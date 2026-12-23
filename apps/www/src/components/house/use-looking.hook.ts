import { type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { Looking } from '#site/lib/house/look';

type Handler = (event: PointerEvent<HTMLElement>) => void;

function useScroll(box: RefObject<HTMLElement | null>, looking: Looking) {
  useEffect(() => {
    const follow = () => {
      const rect = box.current?.getBoundingClientRect();
      if (rect) {
        looking.scroll((rect.top + rect.height / 2) / innerHeight - 0.5);
      }
    };
    follow();
    addEventListener('scroll', follow, { passive: true });
    return () => removeEventListener('scroll', follow);
  }, [box, looking]);
}

const onPointerDown: Handler = (event) => {
  event.currentTarget.setPointerCapture(event.pointerId);
};

/** Lets the reader turn the house with a finger or with the mouse, and lets it turn a little on
 *  its own as they point and scroll. */
export function useLooking() {
  const box = useRef<HTMLDivElement>(null);
  const [looking] = useState(() => new Looking());
  useScroll(box, looking);

  const onPointerMove: Handler = ({ currentTarget, pointerType, buttons, ...event }) => {
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    if (buttons > 0) {
      looking.drag(event.movementX / width);
    } else if (pointerType === 'mouse') {
      looking.point(
        (2 * (event.clientX - left)) / width - 1,
        1 - (2 * (event.clientY - top)) / height,
      );
    }
  };
  const onPointerLeave = () => looking.point(0, 0);

  return { box, looking, handlers: { onPointerDown, onPointerMove, onPointerLeave } };
}
