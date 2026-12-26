const TMDB = 'https://image.tmdb.org';

/** A poster URL from the query string, kept only when it is a TMDB image. */
export function tmdbArt(raw: string | null): string | null {
  let url: URL;
  try {
    url = new URL(raw ?? '');
  } catch {
    return null;
  }
  return url.origin === TMDB ? `${TMDB}${encodeURI(decodeURI(url.pathname))}` : null;
}
