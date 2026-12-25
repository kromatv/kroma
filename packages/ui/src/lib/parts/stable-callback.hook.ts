import { useLayoutEffect, useRef } from 'react';

/** One function identity, forever, whose body always sees the latest render's
 *  values. Reach for it when the FUNCTION ITSELF is a prop, and a moving
 *  identity would re-render a memoised child or a whole list.
 *
 *  `useEffectEvent` is not a substitute: React returns a NEW closure from it on
 *  every render (`updateEvent` in react-dom), which is why React's own advice is
 *  not to pass an effect event to another component. Keep effect events for
 *  reading fresh values inside an effect. */
export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R) {
  const latest = useRef(fn);
  // In an effect: a ref touched during render makes the React Compiler skip the component.
  useLayoutEffect(() => {
    latest.current = fn;
  });
  return (...args: A) => latest.current(...args);
}
