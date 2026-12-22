import type { AdminLibrary } from '@kromatv/client/library';

/** The libraries somebody added. The demo ones, which a server with no media
 * of its own shows, are nobody's answer to where the media is. */
export function ownLibraries(libraries: readonly AdminLibrary[]): AdminLibrary[] {
  return libraries.filter((library) => !library.demo);
}
