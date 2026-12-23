import { type DescribedModule, VersionHistory } from '@kromatv/registry';
import { $ } from 'bun';
import { z } from 'zod';
import { warning } from '../github/actions';
import { oneByOne } from '../one-by-one';
import { describeRelease, type ModuleRelease, manifestPath, Release } from './modules-history';

const CONCURRENCY = 8;

const Contents = z.object({ content: z.string(), encoding: z.literal('base64') });

/** The version history at `url`, or null when none was published yet. */
export async function publishedHistory(url: string): Promise<VersionHistory | null> {
  const res = await fetch(url, { headers: { 'user-agent': 'kroma-ci' } });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`${url}: HTTP ${res.status}`);
  }
  return VersionHistory.parse(await res.json());
}

/** Every release of `repo`, read through `gh`. */
export async function releases(repo: string): Promise<Release[]> {
  const path = `repos/${repo}/releases?per_page=100`;
  const lines = await $`gh api --paginate ${path} --jq ${'.[]|@json'}`.text();
  return lines
    .split('\n')
    .filter(Boolean)
    .map((line) => Release.parse(JSON.parse(line)));
}

async function manifestAt(repo: string, release: ModuleRelease): Promise<unknown> {
  const path = `repos/${repo}/contents/${manifestPath(release.id)}?ref=${encodeURIComponent(release.tag)}`;
  const result = await $`gh api ${path}`.quiet().nothrow();
  if (result.exitCode !== 0) {
    return null;
  }
  const file = Contents.parse(result.json());
  return JSON.parse(Buffer.from(file.content, 'base64').toString('utf8'));
}

function describe(release: ModuleRelease, manifest: unknown): DescribedModule[] {
  const entry = describeRelease(release, manifest);
  if (!entry) {
    warning(`${release.tag}: no readable module.json at the tag; left undescribed`);
    return [];
  }
  return [entry];
}

/** Each of `missing` as its manifest at the tag describes it; one with no readable manifest is left out. */
export async function describeAll(
  repo: string,
  missing: readonly ModuleRelease[],
): Promise<DescribedModule[]> {
  const batches = Array.from({ length: Math.ceil(missing.length / CONCURRENCY) }, (_, i) =>
    missing.slice(i * CONCURRENCY, (i + 1) * CONCURRENCY),
  );
  const described = await oneByOne(batches, async (batch) => {
    const manifests = await Promise.all(batch.map((release) => manifestAt(repo, release)));
    return batch.flatMap((release, i) => describe(release, manifests[i]));
  });
  return described.flat();
}
