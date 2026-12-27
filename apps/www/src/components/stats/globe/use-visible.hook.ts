import { type RefObject, useEffect, useState } from 'react';
import { watchOnScreen } from '#site/lib/watch-on-screen';

const ANY_OF_IT = {};

/** Whether the element is on screen, so a globe scrolled away stops drawing. */
export function useVisible(target: RefObject<HTMLElement | null>): boolean {
  const [visible, setVisible] = useState(true);

  useEffect(() => watchOnScreen(target, ANY_OF_IT, setVisible), [target]);

  return visible;
}
