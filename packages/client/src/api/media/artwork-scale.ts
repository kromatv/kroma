// Capped at 2: a phone at 3 gains nothing visible, and a fraction would defeat the server's sizes.
function artworkRatio(): number {
  const dpr = (globalThis as { devicePixelRatio?: number }).devicePixelRatio;
  return Math.min(2, Math.max(1, Math.round(dpr ?? 1)));
}

// The server's sizes (`IMAGE_WIDTHS` in api/images.rs). Rounded here because the URL is the
// cache's key: cells of 203 and 219 px would decode the same picture twice.
const ARTWORK_WIDTHS = [160, 240, 320, 480, 780, 960, 1280];
const WIDEST_ARTWORK = Math.max(...ARTWORK_WIDTHS);

/** The `?w=` a surface drawn `displayWidth` wide must ask for: device pixels,
 * capped at the widest rendition the server keeps, scaled by the device's
 * artwork-quality setting, then snapped up to a rendition that exists. The one
 * place a drawn size becomes a request, so `resolveArt` and `sizedImageUrl`
 * cannot drift apart. */
export function artworkWidth(displayWidth: number, scale = 1): number {
  const devicePixels = Math.min(displayWidth * artworkRatio(), WIDEST_ARTWORK);
  const asked = Math.max(1, Math.round(devicePixels * Math.min(1, Math.max(0.25, scale))));
  return ARTWORK_WIDTHS.find((bucket) => bucket >= asked) ?? WIDEST_ARTWORK;
}
