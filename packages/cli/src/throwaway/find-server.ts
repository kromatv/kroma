import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ownVersion } from '../scaffold/versions';

const IMAGE = 'ghcr.io/kromatv/kroma';

/** The server image a CLI at `version` runs: the last stable one, or for a
 *  canary the last build of `main`, the only one its modules install on. */
export function imageFor(version: string): string {
  return `${IMAGE}:${version.includes('-canary') ? 'latest' : 'stable'}`;
}

export interface ThrowawayOptions {
  serverBin?: string;
  serverImage?: string;
}

/** How to get a server: a binary to run, the KROMA repository to build one
 *  from, or a Docker image. `repo` is the checkout the module sits in, if any. */
export type Launch =
  | { kind: 'binary'; path: string; repo: string | null }
  | { kind: 'source'; repo: string }
  | { kind: 'docker'; image: string };

const NONE = `no server answers, and there is none to start. Either:
  - pass --server-bin <path> (or set KROMA_SERVER_BIN) to run a kroma-server binary,
  - run kroma dev inside the KROMA repository, which builds the server from source,
  - or install Docker, to run ${IMAGE}.
Or pass --server <url> for a server that is already running.`;

/** The KROMA checkout `dir` sits in: the nearest directory above it holding a
 *  `package.json` and the `kroma-server` crate in `server/`. */
export function findRepo(dir: string): string | null {
  if (isRepoRoot(dir)) {
    return dir;
  }
  const parent = dirname(dir);
  return parent === dir ? null : findRepo(parent);
}

function isRepoRoot(dir: string): boolean {
  const crate = join(dir, 'server', 'Cargo.toml');
  return (
    existsSync(join(dir, 'package.json')) &&
    existsSync(crate) &&
    /^name\s*=\s*"kroma-server"/m.test(readFileSync(crate, 'utf8'))
  );
}

/** Picks the first way to a server that this machine has: `--server-bin` or
 *  `KROMA_SERVER_BIN`, then `--server-image`, then the repository, then
 *  Docker. Throws, naming all of them, when there is none. */
export function findServer(
  options: ThrowawayOptions,
  repo: string | null,
  onPath: (command: string) => boolean,
): Launch {
  const binary = options.serverBin ?? process.env.KROMA_SERVER_BIN?.trim();
  if (binary) {
    return { kind: 'binary', path: resolve(binary), repo };
  }
  if (options.serverImage) {
    return { kind: 'docker', image: options.serverImage };
  }
  if (repo) {
    return { kind: 'source', repo };
  }
  if (onPath('docker')) {
    return { kind: 'docker', image: imageFor(ownVersion()) };
  }
  throw new Error(NONE);
}
