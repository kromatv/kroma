/** Where each row of a list comes in the order the remote walks. */
export type Places = ReadonlyMap<string, number>;

/** A place above 0 for each of `keys`, in their order. A key with a place in `held` keeps it, and a
 *  new one takes a place between those it is written between. */
export function placesOf(keys: readonly string[], held: Places): Places {
  const places = new Map<string, number>();
  const each = [...new Set(keys)];
  let last = 0;
  each.forEach((key, at) => {
    const kept = each.slice(at).map((other) => held.get(other) ?? 0);
    const own = held.get(key) ?? 0;
    const next = kept.find((place) => place > last) ?? last + 2;
    last = own > last ? own : (last + next) / 2;
    places.set(key, last);
  });
  return places;
}

/** Whether two orders give every row the same place. */
export const samePlaces = (one: Places, other: Places) =>
  one.size === other.size && [...one].every(([key, place]) => other.get(key) === place);
