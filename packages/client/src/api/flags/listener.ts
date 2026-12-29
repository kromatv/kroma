import type { ServerEvent } from '../events';
import type { FlagValues } from './values';

interface FlagsHeld {
  held: () => FlagValues | undefined;
  refresh: () => void;
}

function differ(said: FlagValues, held: FlagValues = {}): boolean {
  const keys = new Set([...Object.keys(said), ...Object.keys(held)]);
  return [...keys].some((key) => said[key] !== held[key]);
}

function hasMoved(event: ServerEvent, held: () => FlagValues | undefined): boolean {
  if (event.type === 'hello') {
    return event.flags !== undefined && differ(event.flags, held());
  }
  return event.type === 'flags.updated';
}

/** What the event socket's frames do to the features an app holds: `refresh`
 *  asks for the account again when one changed hands, and when a socket opens
 *  on others than `held`, as on a phone that slept through the change. */
export function flagsListener({ held, refresh }: FlagsHeld): (event: ServerEvent) => void {
  return (event) => {
    if (hasMoved(event, held)) {
      refresh();
    }
  };
}
