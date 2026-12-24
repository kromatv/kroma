import { DEFAULT_REPO } from './attach';
import { DEFAULT_METRO_PORT } from './metro';
import type { Screen } from './shot';
import { DEFAULT_TARGETS, type Target, targetsFrom } from './targets';

const DEFAULT_SETTLE_MS = 600;

const USAGE = `usage: bun run shots:pr <slug> [options]

  --route <name>     TV route to open (default: home). See TvRoutes in packages/tv/src/shared/navigation/router.tsx.
  --params <json>    Params for a route that takes them, e.g. --params '{"kind":"films"}'
  --path <path>      URL path for the web client (default: /)
  --targets <list>   Comma-separated (default: ${DEFAULT_TARGETS.join(',')})
  --keys <list>      Remote keys pressed before the shutter, e.g. ArrowDown,Enter
  --settle <ms>      Extra wait before the shutter (default: ${DEFAULT_SETTLE_MS})
  --seed <file>      JSON of localStorage entries for a signed-in session
  --port <n>         Override the dev-server port (one dom target at a time)
  --metro-port <n>   Metro port for the native targets (default: ${DEFAULT_METRO_PORT})
  --publish          Upload as GitHub attachments and print the published markdown
  --repo <owner/name>`;

const DEFAULTS = {
  path: '/',
  route: 'home',
  keys: '',
  settle: String(DEFAULT_SETTLE_MS),
  targets: DEFAULT_TARGETS.join(','),
  repo: DEFAULT_REPO,
};

/** What one run of `shots:pr` was asked for, its defaults filled in. */
export interface ShotRequest {
  slug: string;
  screen: Screen;
  targets: Target[];
  seed: string | undefined;
  port: number | undefined;
  metroPort: number;
  repo: string;
  upload: boolean;
}

const listed = (list: string): string[] =>
  list
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

function parseFlags(argv: string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (!arg.startsWith('--')) {
      throw new Error(`unexpected argument "${arg}"\n\n${USAGE}`);
    }
    const name = arg.slice(2);
    const next = argv[i + 1];
    // A bare flag (--publish) takes the empty string; anything else consumes
    // the token after it.
    if (next === undefined || next.startsWith('--')) {
      flags[name] = '';
    } else {
      flags[name] = next;
      i += 1;
    }
  }
  return flags;
}

/** Reads the command line, or throws what is wrong with it. */
export function shotRequest([slug, ...rest]: string[]): ShotRequest {
  if (!slug || slug.startsWith('--')) {
    throw new Error(USAGE);
  }
  const given = parseFlags(rest);
  const { path, route, keys, settle, targets, repo } = { ...DEFAULTS, ...given };
  const params: unknown = given.params ? JSON.parse(given.params) : undefined;
  const request = {
    slug,
    screen: { path, route, params, keys: listed(keys), settleMs: Number(settle) },
    targets: targetsFrom(targets),
    seed: given.seed,
    port: given.port ? Number(given.port) : undefined,
    metroPort: given['metro-port'] ? Number(given['metro-port']) : DEFAULT_METRO_PORT,
    repo,
    upload: given.publish === '',
  };
  if (request.port !== undefined && request.targets.filter((t) => t.kind === 'dom').length > 1) {
    throw new Error('--port applies to one dom target at a time; narrow --targets');
  }
  return request;
}
