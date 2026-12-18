import { posterWidth, RAIL_RESERVE } from '@kromatv/app';
import type { QueryClient as Kroma } from '@kromatv/client/query';
import { sizedImageUrl } from '@kromatv/core';
import type { QueryClient } from '@tanstack/react-query';
import { gridMetrics } from '#mobile/lib/poster-columns';
import { spacing } from '#mobile/lib/theme';
import type { ArtVault } from './art-vault';

const AT_ONCE = 8;

/** What a poster warm-up asks of the phone: whether it is on Wi-Fi, the
 *  image cache's prefetch, and the width the grids are laid out on. */
export interface ArtPlatform {
  onWifi(): Promise<boolean>;
  prefetch(urls: string[]): Promise<boolean>;
  pageWidth(): number;
}

/** The cards a warm-up draws the posters of, and the vault it fills. */
export interface ArtSource {
  client: Kroma;
  queryClient: QueryClient;
  vault: ArtVault;
}

const isUrl = (url: string | null): url is string => url !== null;

/** Every poster the Films and Series grids and the home rails draw for the
 *  cards the cache holds, once each. */
export function gridPosters({ client, queryClient }: ArtSource, pageWidth: number): string[] {
  const { media } = client.query;
  const { artwork } = client.media;
  const gutters = spacing.md * 2;
  const widths = new Set([
    gridMetrics(pageWidth, gutters).cardW,
    gridMetrics(pageWidth, gutters + RAIL_RESERVE).cardW,
    posterWidth(pageWidth),
  ]);
  const art = [
    ...(queryClient.getQueryData(media.movieCards().queryKey) ?? []).map((card) =>
      artwork.posterFor(card),
    ),
    ...(queryClient.getQueryData(media.showCards().queryKey) ?? []).map((show) =>
      artwork.showPosterFor(show),
    ),
  ];
  const urls = [...widths].flatMap((width) => art.map((url) => sizedImageUrl(url, width)));
  return [...new Set(urls.filter(isUrl))];
}

function chunks(urls: string[]): string[][] {
  return Array.from({ length: Math.ceil(urls.length / AT_ONCE) }, (_unused, at) =>
    urls.slice(at * AT_ONCE, (at + 1) * AT_ONCE),
  );
}

/** On Wi-Fi, fetches the posters of every title the grids list that the vault
 *  does not hold yet, eight at a time, and asks the vault to keep each one. */
export async function warmArt(source: ArtSource, platform: ArtPlatform): Promise<void> {
  if (!(await platform.onWifi())) {
    return;
  }
  const { vault } = source;
  await vault.open();
  const missing = gridPosters(source, platform.pageWidth()).filter(
    (url) => vault.fileOf(url) === null,
  );
  const fetchAndKeep = async (batch: string[]) => {
    await platform.prefetch(batch).catch(() => false);
    for (const url of batch) {
      vault.keep(url);
    }
  };
  await chunks(missing).reduce(
    (done, batch) => done.then(() => fetchAndKeep(batch)),
    Promise.resolve(),
  );
}
