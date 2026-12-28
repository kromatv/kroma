import type { ProfilePointer } from './storage';

/** Whether both name the same profile of the same server. */
export function sameProfile(a: ProfilePointer, b: ProfilePointer): boolean {
  return a.serverUrl === b.serverUrl && a.userId === b.userId;
}
