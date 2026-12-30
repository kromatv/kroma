import { entryLogo, type HomeEntry } from '@kromatv/core';
import { useGround } from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const SHARP = 2;

/** What a title's words stand on: a picture darkened for them, or one that melts into the page. */
export type TitleTone = 'art' | 'page';

/** The address of a title's logo drawn `width` wide on a `tone`, or null where it has none. */
export function useTitleLogo(width: number, tone: TitleTone = 'art') {
  const { client, imageUrl } = useAppPlatform();
  const page = useGround();
  const look = {
    width: Math.round(width * SHARP),
    ground: tone === 'page' ? page : 'dark',
  } as const;

  return (entry: HomeEntry): string | null => {
    const logo = client && entryLogo(client, entry, look);
    return logo ? imageUrl(logo) : null;
  };
}
