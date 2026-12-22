import { useCallback, useLayoutEffect, useRef } from 'react';

/** A press that runs the handler of the last drawn frame. The platform's
 *  pressable takes a new handler only after that frame is on screen, and until
 *  then it still answers with the one before it. */
function useLatestPress(press: () => void): () => void {
  const latest = useRef(press);
  useLayoutEffect(() => {
    latest.current = press;
  });
  return useCallback(() => latest.current(), []);
}

export { useLatestPress };
