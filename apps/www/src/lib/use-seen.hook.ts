import { useEffect, useRef, useState } from 'react';
import { watchOnScreen } from '#site/lib/watch-on-screen';

const THIRD = { threshold: 0.35 };

/** Whether a third of the element has been on screen once. */
export function useSeen<T extends HTMLElement>() {
  const target = useRef<T>(null);
  const [isSeen, setIsSeen] = useState(false);
  useEffect(() => (isSeen ? undefined : watchOnScreen(target, THIRD, setIsSeen)), [isSeen]);
  return { target, isSeen };
}
