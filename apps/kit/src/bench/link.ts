/** What a link into the app asks the bench for: the address the report goes to,
 *  and the components to measure. */
export interface BenchLink {
  readonly to: string;
  readonly only: string;
}

const OPENS = 'kroma-kit://bench?';

/** The bench `url` asks for, or null when it opens something else. */
export function benchLink(url: string | null): BenchLink | null {
  if (!url?.startsWith(OPENS)) {
    return null;
  }
  const query = new URLSearchParams(url.slice(OPENS.length));
  const to = query.get('to');
  return to ? { to, only: query.get('only') ?? '' } : null;
}
