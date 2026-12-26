import { useEffect, useRef } from 'react';
import { webDocument } from '../dom/dom';
import { useStableCallback } from '../parts/stable-callback.hook';

/**
 * A hover handler that ignores what arrives under a pointer at rest. A browser
 * reports a hover whenever a row appears or scrolls under a still pointer, though
 * nobody pointed at anything. The pointer counts as at rest from the start and from
 * every key press until it next moves, and moving it picks up what it rested on.
 */
function useDeliberateHover<T>(onHover: (target: T) => void): (target: T) => void {
  const atRest = useRef(webDocument() !== null);
  const under = useRef<T | null>(null);
  const report = useStableCallback(onHover);

  useEffect(() => {
    const page = webDocument();
    const onMove = () => {
      atRest.current = false;
      if (under.current !== null) {
        report(under.current);
      }
      under.current = null;
    };
    const onKey = () => {
      atRest.current = true;
    };
    page?.addEventListener('mousemove', onMove, true);
    page?.addEventListener('keydown', onKey, true);
    return () => {
      page?.removeEventListener('mousemove', onMove, true);
      page?.removeEventListener('keydown', onKey, true);
    };
  }, [report]);

  return useStableCallback((target: T) => {
    if (atRest.current) {
      under.current = target;
    } else {
      report(target);
    }
  });
}

export { useDeliberateHover };
