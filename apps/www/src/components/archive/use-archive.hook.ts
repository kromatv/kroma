import { useState } from 'react';
import { docs } from '#site/components/download/links.component';
import { useDownloadChannelChoice } from '#site/components/download/use-channel-choice.hook';
import { type BuildFilter, NO_FILTER, selectBuilds } from '#site/lib/build-select';
import type { ChannelBuild } from '#site/lib/channels';
import type { DownloadChannel } from '#site/lib/download-channel';
import type { SiteDownload, SiteRelease } from '#site/lib/releases';
import { useCanaryDownloads } from '#site/lib/use-canary-downloads.hook';

const PAGE_SIZE = 15;

export interface ArchiveBuild {
  key: string;
  version: string;
  at: string | null;
  downloads: readonly SiteDownload[];
  notesUrl: string;
}

const fromRelease = (release: SiteRelease): ArchiveBuild => ({
  key: release.tag,
  version: release.version,
  at: release.publishedAt,
  downloads: release.downloads,
  notesUrl: release.notesUrl,
});

const fromCanary = (build: ChannelBuild): ArchiveBuild => ({
  key: `${build.version}-${build.builtAt}`,
  version: build.version ?? 'canary',
  at: build.builtAt,
  downloads: build.downloads,
  notesUrl: docs.releases,
});

export interface Published {
  releases: readonly SiteRelease[];
  canary: readonly ChannelBuild[];
}

/** Every build of the channel the reader is on, narrowed to what they asked for. */
export function useArchive({ releases, canary }: Published) {
  const { channel, choose } = useDownloadChannelChoice();
  const [filter, setFilter] = useState<BuildFilter>(NO_FILTER);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const rolling = useCanaryDownloads(canary, channel === 'canary');
  const builds = channel === 'stable' ? releases.map(fromRelease) : rolling.map(fromCanary);
  const rows = selectBuilds(builds, (build) => build, filter).map(({ item, downloads }) => ({
    ...item,
    downloads,
  }));

  return {
    channel,
    filter,
    newest: builds[0]?.key,
    total: rows.length,
    shown: rows.slice(0, limit),
    choose: (next: DownloadChannel) => {
      choose(next);
      setLimit(PAGE_SIZE);
    },
    narrow: (change: Partial<BuildFilter>) => {
      setFilter({ ...filter, ...change });
      setLimit(PAGE_SIZE);
    },
    more: () => setLimit(limit + PAGE_SIZE),
  };
}

export type Archive = ReturnType<typeof useArchive>;
