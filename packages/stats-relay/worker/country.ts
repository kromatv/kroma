import { z } from 'zod';

// Cloudflare spells "could not tell" as XX and a Tor exit as T1. Neither is a place.
const NOT_A_PLACE = new Set(['XX', 'T1']);

// The edge's own view of the request. `cf.country` is on every request a
// Worker receives; the `cf-ipcountry` header is only added once the zone's IP
// Geolocation setting is on, which is easy to leave off and invisible when it is.
const EdgeFacts = z.object({ cf: z.object({ country: z.string() }).partial() }).partial();

/** The country the edge placed this request in, or `null`. */
export function country(request: Request): string | null {
  const facts = EdgeFacts.safeParse(request);
  const seen = facts.success ? facts.data.cf?.country : undefined;
  const code = (seen ?? request.headers.get('cf-ipcountry') ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && !NOT_A_PLACE.has(code) ? code : null;
}
