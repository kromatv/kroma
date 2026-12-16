import { type RefObject, useCallback, useEffect, useState } from 'react';

interface EdgeFades {
  start: boolean;
  end: boolean;
}

/** Which edges of a horizontal scroller are clipping content, so the strip can
 * fade exactly the sides that hide more chips. Measured a frame after every
 * render and on every window resize; `update` measures now, for a scroll. */
export function useEdgeFades(strip: RefObject<HTMLDivElement | null>) {
  const [fades, setFades] = useState<EdgeFades>({ start: false, end: false });
  const update = useCallback(() => {
    const el = strip.current;
    if (!el) {
      return;
    }
    const travelled = Math.abs(el.scrollLeft);
    const start = travelled > 2;
    const end = travelled < el.scrollWidth - el.clientWidth - 2;
    setFades((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, [strip]);
  useEffect(() => {
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [update]);
  useEffect(() => {
    const frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  });
  return { fades, update };
}

/** The mask that fades the edges `useEdgeFades` reports, or none when neither
 * edge clips. */
export function fadeMask({ start, end }: EdgeFades): string | undefined {
  if (!(start || end)) {
    return undefined;
  }
  const from = start ? 'transparent, #000 32px' : '#000';
  const to = end ? '#000 calc(100% - 32px), transparent' : '#000';
  return `linear-gradient(90deg, ${from}, ${to})`;
}
