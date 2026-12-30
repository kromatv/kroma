import { site } from '@kromatv/site-meta';
import { type ChannelBuild, ROLLING_TAG } from '#site/lib/channels';
import type { TargetId } from '#site/lib/release-targets';
import type { SiteDownload, SiteRelease } from '#site/lib/releases';

/** Which builds `/download` hands over: the newest release, or the newest of main. */
export type DownloadChannel = 'stable' | 'canary';

/** What each channel has to give; null for one that published nothing. */
export type Channels = Readonly<Record<DownloadChannel, SiteRelease | null>>;

/** One file for a platform, and the channel it comes from. */
export interface Offer {
  file: SiteDownload;
  channel: DownloadChannel;
}

const OTHER = { stable: 'canary', canary: 'stable' } as const;

/** The channel's own file for a platform, or null when it has none. */
export function fileIn(release: SiteRelease | null, target: TargetId): SiteDownload | null {
  return release?.downloads.find((file) => file.target === target) ?? null;
}

/**
 * The file a platform is offered: the one of the chosen channel, or the other
 * channel's when only that one has it. An app too new for a release is there
 * to be tried rather than missing.
 */
export function offerFor(
  target: TargetId,
  channels: Channels,
  chosen: DownloadChannel,
): Offer | null {
  for (const channel of [chosen, OTHER[chosen]]) {
    const file = fileIn(channels[channel], target);
    if (file) {
      return { file, channel };
    }
  }
  return null;
}

/** The channel a `?channel=` query asks for; anything but `canary` is stable. */
export const channelFromSearch = (search: string): DownloadChannel =>
  new URLSearchParams(search).get('channel') === 'canary' ? 'canary' : 'stable';

/**
 * The canary channel as one release: for every platform, the file of the newest
 * build that carries one. A push that touched only the desktop rebuilds only the
 * desktop, so the newest build alone would leave the server and the televisions
 * without a file. Null when CI published nothing outside a release.
 */
export function canaryRelease(builds: readonly ChannelBuild[]): SiteRelease | null {
  const ordered = [...builds].sort((a, b) => Date.parse(b.builtAt) - Date.parse(a.builtAt));
  const newest = ordered[0];
  if (!newest) {
    return null;
  }
  const files = ordered
    .flatMap((build) =>
      build.downloads.map((file) => ({ file, at: Date.parse(file.builtAt ?? build.builtAt) })),
    )
    .sort((a, b) => b.at - a.at)
    .map(({ file }) => file);
  return {
    version: newest.version ?? 'canary',
    tag: ROLLING_TAG.canary,
    publishedAt: newest.builtAt,
    notesUrl: site.links.releases,
    downloads: files.filter(
      ({ target }, at) => files.findIndex((file) => file.target === target) === at,
    ),
  };
}
