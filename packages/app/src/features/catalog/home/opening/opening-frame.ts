const WIDE = 720;
const TALL = {
  narrow: { share: 0.82, least: 520, most: 760 },
  wide: { share: 0.86, least: 560, most: 860 },
} as const;

/** What the home's opening is laid out from: the page's width and the window's height. */
export interface OpeningRoom {
  pageWidth: number;
  windowHeight: number;
}

/** The opening's box: most of the window, so the first row shows under it. `wide` sets its controls on one line. */
export interface OpeningFrame {
  wide: boolean;
  height: number;
}

/** The {@link OpeningFrame} of a page. */
export function openingFrame({ pageWidth, windowHeight }: Readonly<OpeningRoom>): OpeningFrame {
  const wide = pageWidth >= WIDE;
  const { share, least, most } = wide ? TALL.wide : TALL.narrow;
  return { wide, height: Math.round(Math.min(most, Math.max(least, windowHeight * share))) };
}
