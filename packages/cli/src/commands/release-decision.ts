import { compareRaw, parse } from '@kromatv/registry';
import type { Catalog, Entry } from '../bundle/catalog';
import { type Bundle, toEntries } from '../bundle/read';
import { floorBeyondRelease } from '../server-floor';
import { byCodeUnit } from '../sort';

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

/** A module that names no source points at the repository its release is on. */
const withSource = (entry: Entry, repo: string): Entry => ({
  ...entry,
  repository: entry.repository ?? `https://github.com/${repo}`,
});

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

interface Outcome {
  listed?: Entry;
  publish?: PlannedRelease;
  unchanged?: string;
  stale?: string;
  error?: string;
}

function outcomeOf(entry: Entry, live: Entry | undefined, server?: string): Outcome {
  const { id, version } = entry;
  if (!parse(version)) {
    return {
      error: `${id}: version ${JSON.stringify(version)} is not semver, so it cannot be ordered against what is published`,
    };
  }
  const beyond = server ? floorBeyondRelease(entry, server) : null;
  return beyond ? { listed: live, error: beyond } : orderedOutcome(entry, live);
}

function orderedOutcome(entry: Entry, live: Entry | undefined): Outcome {
  const { id, version } = entry;
  const verdict = verdictFor(entry, live);
  if (verdict.kind === 'new' || verdict.kind === 'publish') {
    return { listed: entry, publish: planned(entry, verdict.kind) };
  }
  if (verdict.kind === 'unchanged') {
    return { listed: live, unchanged: id };
  }
  if (verdict.kind === 'stale') {
    return { listed: live, stale: staleWords(entry, verdict.published) };
  }
  return {
    listed: live,
    error: `${id}: version ${version} is OLDER than the published ${verdict.published}; a release cannot go backwards. \`kroma stamp\` builds from the published version`,
  };
}

function planned({ id, version, artifacts }: Entry, reason: 'new' | 'publish'): PlannedRelease {
  const files = artifacts.flatMap(({ file }) => [file, `${file}.sha256`]);
  return { id, version, tag: tagFor(id, version), files, reason };
}

function staleWords({ id, version }: Entry, published: string): string {
  return [
    `${id}: the bundle changed but the version did not.`,
    `    module.json says ${version}, which is already published`,
    `    Build it with \`kroma stamp\`, which gives it the next version, or set one past ${published} in module.json.`,
  ].join('\n');
}

export interface ReleaseContext {
  repo: string;
  now: string;
  /** The server version being released with the modules, which none of them may need more than. */
  server?: string;
}

/** The whole decision, as data, so the table, the exit code and the tests read
 *  the same answer. */
export function decide(
  bundles: readonly Bundle[],
  published: Catalog,
  { repo, now, server }: ReleaseContext,
): Decisions {
  const live = new Map((published.modules ?? []).map((m) => [m.id, underRepo(m, repo)]));
  const local = toEntries(
    bundles,
    ({ manifest: { id, version } }) =>
      `https://github.com/${repo}/releases/download/${tagFor(id, version)}`,
  ).map((entry) => withSource(entry, repo));
  const packed = new Set(local.map((m) => m.id));
  const outcomes = local.map((entry) => outcomeOf(entry, live.get(entry.id), server));
  const carried = [...live.values()].filter((m) => !packed.has(m.id));

  const modules = [...outcomes.flatMap((o) => o.listed ?? []), ...carried].sort((a, b) =>
    byCodeUnit(a.id, b.id),
  );
  return {
    plan: {
      publish: outcomes.flatMap((o) => o.publish ?? []),
      unchanged: outcomes.flatMap((o) => o.unchanged ?? []),
      carried: carried.map((m) => m.id),
    },
    catalog: { schema: 2, generatedAt: now, modules },
    stale: outcomes.flatMap((o) => o.stale ?? []),
    errors: outcomes.flatMap((o) => o.error ?? []),
  };
}
