import { z } from 'zod';

/** A point on earth, in degrees. */
export interface Point {
  latitude: number;
  longitude: number;
}

/** Where relays can be: the country as people know it, and the city when it has several. */
export interface Place {
  id: string;
  country: string;
  city: string | null;
}

interface Spot extends Omit<Place, 'id'> {
  at: Point;
}

const SPOTS: Record<string, Spot> = {
  de: { country: 'DE', city: null, at: { latitude: 50.1, longitude: 8.7 } },
  'us-east': { country: 'US', city: 'New York', at: { latitude: 40.7, longitude: -74 } },
  'us-west': { country: 'US', city: 'Los Angeles', at: { latitude: 34, longitude: -118.2 } },
  au: { country: 'AU', city: null, at: { latitude: -33.9, longitude: 151.2 } },
  sg: { country: 'SG', city: null, at: { latitude: 1.4, longitude: 103.8 } },
  jp: { country: 'JP', city: null, at: { latitude: 35.7, longitude: 139.7 } },
};

const degrees = z.string().pipe(z.coerce.number());
const Located = z.object({ cf: z.object({ latitude: degrees, longitude: degrees }) });

/** About where a request comes from, as Cloudflare says, or null when it does not. */
export function pointOf(request: Request): Point | null {
  const located = Located.safeParse(request);
  return located.success ? located.data.cf : null;
}

const radians = (angle: number) => (angle * Math.PI) / 180;

function angleBetween(one: Point, other: Point): number {
  const [north, south] = [radians(one.latitude), radians(other.latitude)];
  const across = Math.cos(radians(one.longitude - other.longitude));
  return Math.acos(
    Math.min(1, Math.sin(north) * Math.sin(south) + Math.cos(north) * Math.cos(south) * across),
  );
}

/** Which of `ids` is nearest to `from`, the first of them when nobody knows where that is. */
export function nearest(ids: readonly string[], from: Point | null): string | null {
  const far = (id: string) => {
    const spot = SPOTS[id];
    return from && spot ? angleBetween(from, spot.at) : Math.PI;
  };
  return ids.reduce<string | null>(
    (best, id) => (best === null || far(id) < far(best) ? id : best),
    null,
  );
}

/** What an owner is shown of the places in `ids`. */
export function placesOf(ids: readonly string[]): Place[] {
  return ids.flatMap((id) => {
    const spot = SPOTS[id];
    return spot ? [{ id, country: spot.country, city: spot.city }] : [];
  });
}
