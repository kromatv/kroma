/** Metres in a second. */
export const SPEED = 1.7;

/** Metres from one parcel of light to the next. */
export const SPACING = 1.5;

/** How far the light of a parcel has to go before it is as bright as it gets. */
const SOFT = 0.35;

/** A parcel on its way: how far it has come, and how bright it is. */
export interface Parcel {
  along: number;
  light: number;
}

/** Every parcel on a way `long` metres, once the first of them has `travelled` this far. */
export function parcelsOn(long: number, travelled: number): Parcel[] {
  const first = travelled % SPACING;
  const count = Math.max(0, Math.ceil((long - first) / SPACING));
  return Array.from({ length: count }, (_, index) => {
    const along = first + index * SPACING;
    return { along, light: Math.min(1, along / SOFT, (long - along) / SOFT) };
  });
}
