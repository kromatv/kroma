import { Children, isValidElement, type ReactNode, Suspense } from 'react';
import { placeOf } from './framing';
import { PlaceContext } from './place.context';

/** Stands its children side by side, in the order they are written. */
export function Row({ children }: Readonly<{ children: ReactNode }>) {
  const cast = Children.toArray(children).filter((one) => isValidElement(one));
  const places = cast.map((_, index) => placeOf(index, cast.length));
  return cast.map((kromie, index) => (
    <PlaceContext key={kromie.key} value={places[index] ?? null}>
      <Suspense fallback={null}>{kromie}</Suspense>
    </PlaceContext>
  ));
}
