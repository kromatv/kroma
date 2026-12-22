import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareRaw, foldHistory, parse, type VersionHistory } from '@kromatv/registry';
import type { Catalog, Entry } from '../bundle/catalog';
import { type Bundle, readBundles, toEntries } from '../bundle/read';
import { versions } from '../scaffold/plan';
import { floorBeyondRelease } from '../server-floor';
import { byCodeUnit } from '../sort';
import { DEFAULT_CATALOG, defaultHistory, loadHistory, loadPublished } from './published';
import { resolveDir } from './registry';
import { report } from './release-report';
import { withoutDeleted } from './withdrawn';

/** The git tag a module's release is cut under. Kept in one place: the workflow,
 *  the catalog URLs and the recovery path must all agree on it. */
export function tagFor(id: string, version: string): string {
  return `${id}@${version}`;
}

const RELEASE_DOWNLOAD = /^(https:\/\/github\.com\/)[^/]+\/[^/]+(\/releases\/download\/)/;

function underRepo(entry: Entry, repo: string): Entry {
  const move = (url: string): string =>
    url.replace(RELEASE_DOWNLOAD, (_, host: string, tail: string) => `${host}${repo}${tail}`);
  return {
    ...entry,
    url: move(entry.url),
    artifacts: entry.artifacts.map((a) => ({ ...a, url: move(a.url) })),
  };
}

export type Verdict =
  | { kind: 'new' }
  | { kind: 'publish'; from: string }
  | { kind: 'unchanged' }
  | { kind: 'stale'; published: string }
  | { kind: 'backwards'; published: string };

/**
 * What should happen to one module, given what is live and what was just packed.
 * At the same version, the bundle's content hash is compared with the published
 * one; a published entry that recorded none says nothing either way.
 */
export function verdictFor(local: Entry, live: Entry | undefined): Verdict {
  if (!live) {
    return { kind: 'new' };
  }
  const order = compareRaw(local.version, live.version);
  if (order < 0) {
    return { kind: 'backwards', published: live.version };
  }
  if (order > 0) {
    return { kind: 'publish', from: live.version };
  }

  const published = live.artifacts[0]?.contentHash;
  if (published && published !== local.artifacts[0]?.contentHash) {
    return { kind: 'stale', published: live.version };
  }
  return { kind: 'unchanged' };
}

export interface PlannedRelease {
  id: string;
  version: string;
  tag: string;
  files: string[];
  reason: 'new' | 'publish';
}

export interface Plan {
  publish: PlannedRelease[];
  unchanged: string[];
  /** In the live catalog but not packed here: kept, so a partial run cannot
   *  delete the rest from everyone's Store. */
  carried: string[];
}

export interface Decisions {
  plan: Plan;
  catalog: Catalog;
  /** Changed bytes with no version bump: a warning by default, fatal under `--strict`. */
  stale: string[];
  /** Backwards or unorderable versions: always fatal. */
  errors: string[];
}

/** The whole decision, as data, so the table, the exit code and the tests read
 *  the same answer. */
export function decide(
  bundles: readonly Bundle[],
  published: Catalog,
  repo: string,
  now: string,
  release?: string,
): Decisions {
  const live = new Map((published.modules ?? []).map((m) => [m.id, m]));
  const local = toEntries(
    bundles,
    (b) =>
      `https://github.com/${repo}/releases/download/${tagFor(b.manifest.id, b.manifest.version)}`,
  );

  const plan: Plan = { publish: [], unchanged: [], carried: [] };
  const stale: string[] = [];
  const errors: string[] = [];
  const entries: Entry[] = [];

  for (const entry of local) {
    if (!parse(entry.version)) {
      errors.push(
        `${entry.id}: version ${JSON.stringify(entry.version)} is not semver, so it cannot be ordered against what is published`,
      );
      continue;
    }
    const beyond = release ? floorBeyondRelease(entry, release) : null;
    if (beyond) {
      errors.push(beyond);
      const kept = live.get(entry.id);
      if (kept) {
        entries.push(underRepo(kept, repo));
      }
      continue;
    }
    const verdict = verdictFor(entry, live.get(entry.id));
    switch (verdict.kind) {
      case 'new':
      case 'publish':
        plan.publish.push({
          id: entry.id,
          version: entry.version,
          tag: tagFor(entry.id, entry.version),
          files: entry.artifacts.flatMap((a) => [a.file, `${a.file}.sha256`]),
          reason: verdict.kind,
        });
        entries.push(entry);
        break;
      case 'unchanged':
        plan.unchanged.push(entry.id);
        entries.push(underRepo(live.get(entry.id) as Entry, repo));
        break;
      case 'stale':
        stale.push(
          [
            `${entry.id}: the bundle changed but the version did not.`,
            `    module.json says ${entry.version}, which is already published`,
            `    Build it with \`kroma stamp\`, which gives it the next version, or set one past ${verdict.published} in module.json.`,
          ].join('\n'),
        );
        entries.push(underRepo(live.get(entry.id) as Entry, repo));
        break;
      case 'backwards':
        errors.push(
          `${entry.id}: version ${entry.version} is OLDER than the published ${verdict.published}; a release cannot go backwards. \`kroma stamp\` builds from the published version`,
        );
        entries.push(underRepo(live.get(entry.id) as Entry, repo));
        break;
    }
  }

  const packed = new Set(local.map((m) => m.id));
  for (const [id, entry] of live) {
    if (!packed.has(id)) {
      plan.carried.push(id);
      entries.push(underRepo(entry, repo));
    }
  }

  entries.sort((a, b) => byCodeUnit(a.id, b.id));
  return { plan, catalog: { schema: 2, generatedAt: now, modules: entries }, stale, errors };
}

export interface ReleaseOptions {
  repo?: string;
  published?: string;
  publishedHistory?: string;
  from?: string;
  out?: string;
  dryRun?: boolean;
  strict?: boolean;
  cwd?: string;
}

/** The plan `kroma release` writes: what `decide` says of the modules the
 *  repository has, and the ids it deleted, which leave the catalog. */
export interface ReleasePlan extends Plan {
  withdrawn: string[];
}

function repoOf({ repo = process.env.GITHUB_REPOSITORY }: ReleaseOptions): string {
  if (!repo) {
    throw new Error('--repo owner/name is required (or set GITHUB_REPOSITORY)');
  }
  return repo;
}

interface Output {
  plan: ReleasePlan;
  catalog: Catalog;
  history: VersionHistory;
}

function write(outDir: string, { plan, catalog, history }: Output): void {
  const files = { 'modules.json': catalog, 'history.json': history, 'plan.json': plan };
  mkdirSync(outDir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(outDir, name), `${JSON.stringify(content, null, 2)}\n`);
  }
  console.log(
    `\n${plan.publish.length} release(s) to cut; catalog describes ${catalog.modules.length} module(s) -> ${outDir}`,
  );
}

/** `kroma release`: decide which packed modules publish on their own tags, and
 *  merge the catalog against what is already live, without the modules the
 *  repository deleted. Writes `modules.json`, `history.json` and `plan.json`
 *  under `--out`. */
export async function releaseCommand(options: ReleaseOptions): Promise<number> {
  const repo = repoOf(options);
  const { cwd = process.cwd(), strict = false } = options;
  const bundles = readBundles(resolveDir(options.from, 'dist/modules', cwd));
  const live = await loadPublished(options.published ?? DEFAULT_CATALOG);
  const known = await loadHistory(options.publishedHistory ?? defaultHistory(repo));
  const kept = withoutDeleted(live, cwd);
  const now = new Date().toISOString();
  const decided = decide(bundles, kept.catalog, repo, now, versions(cwd).server);
  const plan = { ...decided.plan, withdrawn: kept.withdrawn };
  if (!report({ ...decided, plan }, { strict })) {
    return 1;
  }
  if (options.dryRun) {
    console.log('\n--dry-run: wrote nothing');
    return 0;
  }
  const { catalog } = decided;
  const history = foldHistory(known, catalog.modules, now);
  write(resolveDir(options.out, 'dist/registry', cwd), { plan, catalog, history });
  return 0;
}
