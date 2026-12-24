import { packageArch, type SpkArch } from '#site/lib/arch';
import type { Catalog } from '#site/lib/catalog';
import { cmpEntryVersion, type Entry, entryVersion } from '#site/lib/catalog-entry';
import { toDsmPackage } from '#site/lib/dsm-package';

export interface Asked {
  request: Request;
  url: URL;
}

export type Feed = (catalog: Catalog, asked: Asked) => unknown;

const FIRST_DSM = 7;

const newest = (catalog: Catalog, channel: Entry['channel'], arch: SpkArch | null) =>
  catalog.entries.find((e) => e.channel === channel && e.arch === arch);

const offer = (entry: Entry | undefined, catalog: Catalog, { url }: Asked) => ({
  packages: entry ? [toDsmPackage(entry, url.origin, catalog.repo)] : [],
});

const channelFeed =
  (channel: Entry['channel']): Feed =>
  (catalog, asked) =>
    offer(
      newest(catalog, channel, packageArch(asked.url.searchParams.get('arch'))),
      catalog,
      asked,
    );

const everyRelease: Feed = ({ fetchedAt, repo, entries }) => ({
  fetchedAt,
  repo,
  packages: entries.map((e) => ({
    channel: e.channel,
    arch: e.arch,
    version: entryVersion(e),
    published: e.publishedAt,
    size: e.info?.size ?? e.spkSize,
    md5: e.info?.md5,
    link: e.spkUrl,
    release: e.releaseUrl,
  })),
});

async function dsmParams({ request, url }: Asked): Promise<URLSearchParams> {
  if (request.method !== 'POST') {
    return url.searchParams;
  }
  try {
    return new URLSearchParams(await request.text());
  } catch {
    return new URLSearchParams();
  }
}

const tooOld = (major: string | null) => Number.parseInt(major ?? '', 10) < FIRST_DSM;

// On a tie stable wins: its .spk is the released one.
function furthest(stable: Entry | undefined, canary: Entry | undefined): Entry | undefined {
  if (!stable || !canary) {
    return stable ?? canary;
  }
  return cmpEntryVersion(canary, stable) > 0 ? canary : stable;
}

function subscribed(catalog: Catalog, params: URLSearchParams): Entry | undefined {
  const arch = packageArch(params.get('arch'));
  if (!arch || tooOld(params.get('major'))) {
    return undefined;
  }
  const stable = newest(catalog, 'stable', arch);
  return params.get('package_update_channel') === 'beta'
    ? furthest(stable, newest(catalog, 'canary', arch))
    : stable;
}

const packageCenter: Feed = async (catalog, asked) =>
  offer(subscribed(catalog, await dsmParams(asked)), catalog, asked);

/** The JSON documents this source answers, by path: what DSM's Package Center
 *  asks the root for, and the static mirrors beside it. */
export const FEEDS: ReadonlyMap<string, Feed> = new Map([
  ['/', packageCenter],
  ['/catalog.json', channelFeed('stable')],
  ['/canary.json', channelFeed('canary')],
  ['/all.json', everyRelease],
]);
