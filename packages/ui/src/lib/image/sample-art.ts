// For the workbench only. Pinned by `seed`, so a tile keeps its picture, and from Lorem Picsum, so
// nothing licensed to a studio is in the repo. URLs, as Metro's `require` of a .jpg gives an asset
// id and not a string.

const PICSUM = 'https://picsum.photos/seed';

/** Portrait artwork, 2:3, for posters. */
const POSTER_ART = [
  `${PICSUM}/kroma-poster-1/300/450`,
  `${PICSUM}/kroma-poster-2/300/450`,
  `${PICSUM}/kroma-poster-3/300/450`,
  `${PICSUM}/kroma-poster-4/300/450`,
  `${PICSUM}/kroma-poster-5/300/450`,
  `${PICSUM}/kroma-poster-6/300/450`,
] as const;

/** Landscape artwork, 16:9, for thumbnails, hero backdrops and `<Img>`. */
const STILL_ART = [
  `${PICSUM}/kroma-still-1/640/360`,
  `${PICSUM}/kroma-still-2/640/360`,
  `${PICSUM}/kroma-still-3/640/360`,
  `${PICSUM}/kroma-still-4/640/360`,
  `${PICSUM}/kroma-still-5/640/360`,
  `${PICSUM}/kroma-still-6/640/360`,
] as const;

/** Stable pick, so a story that renders a grid gets variety without randomness
 * (and so two runs of the screenshot script frame the same images). */
function posterArt(at: number): string {
  return POSTER_ART[at % POSTER_ART.length] as string;
}

function stillArt(at: number): string {
  return STILL_ART[at % STILL_ART.length] as string;
}

export { POSTER_ART, posterArt, STILL_ART, stillArt };
