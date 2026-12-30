import { useState } from 'react';
import { type Places, placesOf, samePlaces } from '#ui/lib/focus/focus-order';

const NONE: Places = new Map();

/** Where each row of a list comes in the order the remote walks, as the `at` of its
 *  `<FocusPlace>`: a row that arrives late takes its place, and none of the others moves. */
export function useFocusOrder(keys: readonly string[]): Places {
  const [held, setHeld] = useState(NONE);
  const places = placesOf(keys, held);
  if (samePlaces(places, held)) {
    return held;
  }
  setHeld(places);
  return places;
}
