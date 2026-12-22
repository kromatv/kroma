import type { DiscoverEntry } from '@kromatv/client/discovery';

/** The library id of `entry`, or null while the library does not hold it. */
export function heldId({ inLibrary, localId }: Pick<DiscoverEntry, 'inLibrary' | 'localId'>) {
  return inLibrary && localId ? localId : null;
}
