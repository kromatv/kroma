import { site } from '@kromatv/site-meta';
import type { Plugin } from 'vite';
import { type ChannelBuild, toCanaryBuilds } from '../src/lib/channels.ts';
import { Feed } from '../src/lib/release-feed.ts';
import {
  missingTargets,
  type SiteRelease,
  toSiteReleases,
  withoutWithdrawn,
} from '../src/lib/releases.ts';
import { publishedReleases } from './published.ts';
import { siteDataPlugin } from './site-data.ts';

// The site offers the releases as of its last deploy, so `bun run deploy:site`
// has to follow a promotion for the buttons to move on.

const API = `https://api.github.com/repos/${site.repo.replace('https://github.com/', '')}`;
const VERSIONS_IN_DEV = 5;

interface Published {
  releases: SiteRelease[];
  canary: ChannelBuild[];
}

async function fetchReleases(count: number): Promise<Published> {
  const feed = Feed.parse(await publishedReleases(API, count));
  const releases = toSiteReleases(feed);
  if (releases.length === 0) {
    throw new Error(`${API} published no vX.Y.Z release`);
  }

  // Only the newest has to be whole. An old release predates a platform, and
  // failing the build over that would pin the archive to whatever shipped first.
  const missing = missingTargets(releases);
  if (missing.length > 0) {
    throw new Error(`${releases[0]?.tag} carries no file for ${missing.join(', ')}`);
  }
  return { releases: releases.map(withoutWithdrawn), canary: toCanaryBuilds(feed) };
}

/**
 * Serves `virtual:kroma-releases`. A newest release that is missing a
 * platform's file fails the build too: a deploy never ships a download page
 * that has quietly lost a platform.
 */
export const releasesPlugin = (): Plugin =>
  siteDataPlugin<Published>({
    name: 'kroma-releases',
    read: (isBuild) => fetchReleases(isBuild ? Infinity : VERSIONS_IN_DEV),
    empty: { releases: [], canary: [] },
    render: ({ releases, canary }) =>
      [
        `export const releases = ${JSON.stringify(releases)};`,
        `export const release = releases[0] ?? null;`,
        `export const canary = ${JSON.stringify(canary)};`,
      ].join('\n'),
    words: { missing: 'Releases unavailable', without: 'offering no downloads' },
  });
