import { createKromaClient } from '@kromatv/client';
import type { SplashEntry } from '@kromatv/client/media';
import { sizedImageUrl } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { SplashCover } from '@kromatv/ui/kit';
import type { Connection } from '#tv/shared/providers/connection';

// Wide enough to stay sharp on a 1080p panel under the veil, and the widest
// rendition the server makes. The kit's own home backdrop asks for the same.
const SPLASH_W = 960;

export type KnownServers = Pick<Connection, 'activeServerUrl' | 'servers' | 'discovered'>;

/** Every server this television knows of, once each: the active one, the saved
 * ones, then what discovery found. */
export function serverUrls({ activeServerUrl, servers, discovered }: KnownServers): string[] {
  const saved = servers.map(({ url }) => url);
  return [...new Set([activeServerUrl ?? '', ...saved, ...discovered])].filter(Boolean);
}

async function splashOf(baseUrl: string): Promise<SplashEntry[]> {
  try {
    return await createKromaClient({ baseUrl }).media.splash();
  } catch {
    return [];
  }
}

/** The artwork of the first server that has some, asked one after the other
 * while it is still `wanted`. A server too old to know the route answers it
 * with the web app's page, which counts as none. */
export async function firstSplash(
  [url, ...others]: readonly string[],
  wanted: () => boolean,
): Promise<SplashEntry[]> {
  if (!url || !wanted()) {
    return [];
  }
  const entries = await splashOf(url);
  return entries.length > 0 ? entries : firstSplash(others, wanted);
}

/** One cover as the kit's backdrop takes it, at the size it is drawn: a
 * television that decodes the full master pays for that texture on every frame
 * of the drift. */
export function coverOf(
  { backdropUrl, title, year, kind }: SplashEntry,
  { t, scale }: { t: Translate; scale: number },
): SplashCover {
  return {
    url: sizedImageUrl(backdropUrl, SPLASH_W, scale) ?? backdropUrl,
    caption: [title, year].filter(Boolean).join(' · '),
    eyebrow: t(kind === 'show' ? 'content.series' : 'content.film'),
  };
}
