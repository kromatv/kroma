import { useNavigator } from '@kromatv/spatial-nav/react';
import type { FocusDirection } from './focus-platform';
import { useFocusServices } from './focus-services-context';

/** Hands the navigator the press that carried the television's focus out of a platform chrome: a
 *  first arrival places the ring with it, a return shows the ring where it stood. */
export function useFocusArrival(): (direction: FocusDirection) => void {
  const navigator = useNavigator();
  const { remote } = useFocusServices();
  return (direction) => {
    if (navigator.focusedId === null) {
      remote.postRemoteDirection(direction);
    }
  };
}
