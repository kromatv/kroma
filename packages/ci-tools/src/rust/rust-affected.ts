import { isPipeline } from '../lanes/lanes';
import { HOST_CRATES, MEDIA_CRATES, type TestPart } from './rust-scope';

/**
 * Each node and the nodes it path-depends on: `server:<crate>` for a crate, and
 * `server` for the root package and every file outside a crate.
 */
export type Graph = Readonly<Record<string, readonly string[]>>;

/** Which slice of the server workspace a job takes. */
export type ServerPart = 'clippy' | TestPart;

/** One parallel Rust job: a name for its check, and what it runs: the server's
 *  lint, its tests, the tests that repackage films, or the ones that run components. */
export interface Shard {
  name: string;
  part: ServerPart;
}

const SERVER = 'server';

const isOneOf = (crates: readonly string[]) => (node: string) =>
  crates.some((crate) => node === `${SERVER}:${crate}`);

const isMedia = isOneOf(MEDIA_CRATES);
const isHost = isOneOf(HOST_CRATES);

const JOBS: readonly (Shard & { runsFor: (node: string) => boolean })[] = [
  { name: 'server', part: 'core', runsFor: (node) => !isMedia(node) && !isHost(node) },
  { name: 'media', part: 'media', runsFor: isMedia },
  { name: 'module host', part: 'host', runsFor: isHost },
  { name: 'server clippy', part: 'clippy', runsFor: () => true },
];

const CRATE = /^server\/crates\/([^/]+)\//;

const CATALOGS = 'server:kroma-engine';
const TEST_RUNNER = 'server:kroma-wasm-test-runner';
const AUDIT_HOST = 'server:kroma-module-audit';

/** Whether a changed file reaches every crate: the toolchain, the CI workflow and the tools that run it. */
export const reachesEvery = (file: string) => isPipeline(file) || file === 'rust-toolchain.toml';

/**
 * The nodes a changed file belongs to, none for a file no Rust build reads.
 * The core catalogs are kroma-engine's, which embeds them. The server's
 * manifest is every crate's, since each inherits its dependencies from there,
 * and its lockfile is every binary the workspace builds: the server, the test
 * runner and the audit host.
 */
export function nodesOf(file: string, graph: Graph): string[] {
  if (file === 'server/Cargo.toml') {
    return Object.keys(graph);
  }
  if (file === 'server/Cargo.lock') {
    return [SERVER, TEST_RUNNER, AUDIT_HOST];
  }
  if (file.startsWith('packages/core/src/locales/')) {
    return [CATALOGS];
  }
  if (!file.startsWith(`${SERVER}/`)) {
    return [];
  }
  const crate = CRATE.exec(file)?.[1];
  return [crate === undefined ? SERVER : `${SERVER}:${crate}`];
}

function dependents(start: Iterable<string>, graph: Graph): Set<string> {
  const hit = new Set(start);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [id, deps] of Object.entries(graph)) {
      if (!hit.has(id) && deps.some((dep) => hit.has(dep))) {
        hit.add(id);
        grew = true;
      }
    }
  }
  return hit;
}

/**
 * Every node a change can break: the ones it touches, and every one that
 * path-depends on those, transitively.
 */
export function affected(files: readonly string[] | 'all', graph: Graph): string[] {
  const ids = Object.keys(graph);
  if (files === 'all' || files.some(reachesEvery)) {
    return ids;
  }
  const touched = files.flatMap((file) => nodesOf(file, graph)).filter((id) => id in graph);
  const hit = dependents(touched, graph);
  return ids.filter((id) => hit.has(id));
}

/**
 * The parallel jobs for the nodes `hit` names. The crates that repackage films
 * and the ones that run components link few of the others, so most server
 * changes leave their jobs out.
 */
export const shards = (hit: readonly string[]): Shard[] =>
  JOBS.filter(({ runsFor }) => hit.some(runsFor)).map(({ name, part }) => ({ name, part }));

/**
 * The parallel jobs of a push to main that reaches the nodes `hit` names: every
 * one. SonarCloud reads all of main each time, and the lines of a part nobody ran
 * would count as lines without a test.
 */
export const shardsOnMain = (hit: readonly string[], graph: Graph): Shard[] =>
  shards(hit.length > 0 ? Object.keys(graph) : []);
