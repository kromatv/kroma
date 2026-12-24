import { useEffect, useState } from 'react';
import { prefetchImage } from '#ui/lib/image/prefetch-image';
import { safeImageUrl } from '#ui/lib/image/safe-image-url';

interface Slides<Cover> {
  covers: readonly Cover[];
  holdMs: number;
  fadeMs: number;
}

interface Turn {
  slide: number;
  /** The slide that is dissolving under this one, until it is gone. */
  leaving: number | null;
}

function useRotation({ covers: { length }, holdMs, fadeMs }: Slides<unknown>): Turn {
  const [turn, setTurn] = useState<Turn>({ slide: 0, leaving: null });
  useEffect(() => {
    if (length < 2) {
      return undefined;
    }
    const timer = setInterval(
      () => setTurn(({ slide }) => ({ slide: slide + 1, leaving: slide })),
      holdMs,
    );
    return () => clearInterval(timer);
  }, [length, holdMs]);
  const { leaving } = turn;
  useEffect(() => {
    if (leaving === null) {
      return undefined;
    }
    const timer = setTimeout(() => setTurn((was) => ({ ...was, leaving: null })), fadeMs);
    return () => clearTimeout(timer);
  }, [leaving, fadeMs]);
  return turn;
}

/** Turns through `covers`, one for `holdMs` at a time, and fetches the next one
 *  while the current one holds. `leaving` is the cover that is dissolving. */
export function useSplashSlides<Cover extends { url: string }>(options: Slides<Cover>) {
  const { covers } = options;
  const { slide, leaving } = useRotation(options);
  const coverAt = (at: number) => covers[at % covers.length];

  const next = covers.length > 1 ? coverAt(slide + 1)?.url : undefined;
  useEffect(() => {
    const url = safeImageUrl(next ?? null);
    if (url) {
      void prefetchImage(url);
    }
  }, [next]);

  return { slide, cover: coverAt(slide), leaving: leaving === null ? undefined : coverAt(leaving) };
}
