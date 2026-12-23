import { site } from '@kromatv/site-meta';
import type { Plugin } from 'vite';
import { type ChannelBuild, toCanaryBuilds } from '../src/lib/channels.ts';
import { Feed } from '../src/lib/release-feed.ts';
import { missingTargets, type SiteRelease, toSiteReleases } from '../src/lib/releases.ts';
import { publishedReleases } from './published.ts';

// The site offers the releases as of its last deploy, so `bun run deploy:site`
// has to follow a promotion for the buttons to move on.

const API = `https://api.github.com/repos/${site.repo.replace('https://github.com/', '')}`;
const VIRTUAL_ID = 'virtual:kroma-releases';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

const VERSIONS_IN_DEV = 5;

interface Published {
  releases: SiteRelease[];
  canary: ChannelBuild[];
}

const EMPTY: Published = { releases: [], canary: [] };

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
  return { releases, canary: toCanaryBuilds(feed) };
}

/**
 * Serves `virtual:kroma-releases`. A build that cannot reach GitHub, or whose
 * newest release is missing a platform's file, fails: a deploy never ships a
 * download page that has quietly lost a platform. Dev degrades to an
 * empty history instead, so the site still runs offline.
 */
export function releasesPlugin(): Plugin {
  let published: Promise<Published> | undefined;
  let isBuild = false;

  return {
    name: 'kroma-releases',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },
    async load(id) {
      if (id !== RESOLVED_ID) {
        return null;
      }
      published ??= fetchReleases(isBuild ? Infinity : VERSIONS_IN_DEV).catch((err: unknown) => {
        const reason = err instanceof Error ? err.message : String(err);
        if (isBuild) {
          throw new Error(`Releases unavailable: ${reason}`);
        }
        this.warn(`Releases unavailable, offering no downloads: ${reason}`);
        return EMPTY;
      });
      const { releases, canary } = await published;
      return [
        `export const releases = ${JSON.stringify(releases)};`,
        `export const release = releases[0] ?? null;`,
        `export const canary = ${JSON.stringify(canary)};`,
      ].join('\n');
    },
  };
}
