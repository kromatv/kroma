import { entryLogo, type HomeEntry } from '@kromatv/core';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const SHARP = 2;

/** The address of a title's logo drawn `width` wide, or null where it has none. */
export function useTitleLogo(width: number): (entry: HomeEntry) => string | null {
  const { client, imageUrl } = useAppPlatform();

  return (entry) => {
    const logo = client && entryLogo(client, entry, Math.round(width * SHARP));
    return logo ? imageUrl(logo) : null;
  };
}
