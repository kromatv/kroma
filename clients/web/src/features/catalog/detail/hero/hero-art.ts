import { sizedImageUrl } from '@kromatv/core';
import { currentBreakpoint } from '@kromatv/ui/kit';
import { picturesAhead } from '#web/shared/lib/device/pictures-ahead';

const SERVER_WIDTH = 960;

const windowWide = () => (typeof window === 'undefined' ? SERVER_WIDTH : window.innerWidth);

/** The `backdrop` of a title at the width its page draws it. */
export const heroBackdropUrl = (backdrop: string | null): string | null =>
  sizedImageUrl(backdrop, windowWide());

export interface HeroArt {
  poster: string;
  backdrop: string | null;
}

/** Fetches the pictures at the top of a title's page before it opens. A phone draws no poster. */
export function heroArtAhead({ poster, backdrop }: HeroArt): void {
  const beside = currentBreakpoint() === 'base' ? null : poster;
  picturesAhead([heroBackdropUrl(backdrop), beside].filter((url) => url !== null));
}
