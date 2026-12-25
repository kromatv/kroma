import { matchesAny } from '../glob';

interface Lane {
  /** Paths that put a change in this lane. */
  paths: readonly string[];
  /** Paths that never do, even when `paths` matches them. */
  except?: readonly string[];
  /** Whether a unit test puts a change in this lane too. */
  tests?: true;
  /** Prose that is this lane's source all the same, kept in spite of `except`. */
  keep?: readonly string[];
}

const PROSE = ['**/*.md', 'docs/**', '.claude/**', 'LICENSE'];

const TESTS = ['**/*.test.{ts,tsx}', 'packages/{ci-tools,cli}/**/*.fixture.ts'];

const INSTALL = ['bun.lock', 'package.json', 'patches/**', '.bun-version'];

const GUIDES = ['docs/setup/**', 'apps/www/content/docs/**'];

/**
 * What a change can reach, as the jobs that prove it. A lane is a set of
 * path globs; a change is in every lane one of its files matches.
 *
 * `code` stands in for the `paths-ignore` a required check cannot carry: a
 * skipped job reports success, so a docs-only pull request passes the gate
 * without building anything. Every build lane excludes prose for the same
 * reason, `spec` excepted, since that one exists for prose. A unit test runs
 * in the jobs `code` opens, and opens no other lane.
 */
export const LANES = {
  code: { paths: ['**'], except: PROSE, tests: true },
  fleet: {
    paths: [
      'apps/**',
      'clients/**',
      'packages/**',
      'modules/*/ui/**',
      'modules/*/package.json',
      'modules/*/tsconfig.json',
      'tsconfig.base.json',
      'rust-toolchain.toml',
      ...INSTALL,
    ],
    except: PROSE,
  },
  android: {
    paths: [
      'clients/tv-native/**',
      'packages/{lan-beacon,lan-reach,media3-ffmpeg}/**',
      'packages/room-call/{android/**,*.json}',
      ...INSTALL,
    ],
    except: PROSE,
  },
  ios: {
    paths: [
      'clients/mobile/{app.json,app.config.ts,package.json}',
      'clients/mobile/{app-intents,assets/images,modules,plugins}/**',
      'clients/{android-build,build-info}/**',
      'packages/{lan-beacon,lan-reach,media3-ffmpeg}/**',
      'packages/room-call/{ios/**,*.json}',
      ...INSTALL,
    ],
    except: PROSE,
  },
  tvos: {
    paths: [
      'clients/tv-native/{app.json,app.config.ts,package.json,react-native.config.ts}',
      'clients/tv-native/{modules,plugins,targets}/**',
      'clients/{android-build,build-info}/**',
      'packages/{lan-beacon,lan-reach,media3-ffmpeg}/**',
      'packages/room-call/{ios/**,*.json}',
      ...INSTALL,
    ],
    except: [...PROSE, 'clients/tv-native/modules/*/android/**'],
  },
  desktop: {
    paths: [
      'clients/desktop/**',
      'packages/{bundler,client,core,tv,ui}/**',
      'rust-toolchain.toml',
      ...INSTALL,
    ],
    except: PROSE,
  },
  rust: {
    paths: [
      'server/**',
      'modules/**',
      'packages/cli/**',
      'packages/core/src/locales/**',
      'rust-toolchain.toml',
    ],
    except: [...PROSE, 'modules/*/ui/**'],
  },
  wasmhost: {
    paths: ['server/crates/kroma-wasm-host/**', 'server/Cargo.lock', 'rust-toolchain.toml'],
    except: PROSE,
  },
  sdk: {
    paths: [
      'packages/{cli,client,core,i18n,module-sdk,registry,spatial-nav,ui}/**',
      'packages/ci-tools/src/sdk/**',
      'server/crates/{kroma-module-*,kroma-domain,kroma-http,kroma-i18n,kroma-db,kroma-primitives,kroma-testing}/**',
      'server/Cargo.toml',
      ...INSTALL,
    ],
    except: PROSE,
  },
  synology: {
    paths: [
      '.github/workflows/synology.yml',
      'server/**',
      'modules/**',
      'clients/web/**',
      'clients/synology/**',
      'packages/**',
      'releases/**',
      'rust-toolchain.toml',
      ...INSTALL,
    ],
    except: PROSE,
    keep: ['releases/**'],
  },
  site: {
    paths: [
      'apps/www/**',
      'packages/{bundler,registry,site-kit,site-meta,ui}/**',
      ...GUIDES,
      ...INSTALL,
    ],
    except: PROSE,
    keep: GUIDES,
  },
  spec: { paths: ['docs/spec/**'] },
} as const satisfies Record<string, Lane>;

export type LaneName = keyof typeof LANES;

export const LANE_NAMES = Object.keys(LANES) as LaneName[];

/**
 * A change here rewires this pipeline itself, so every lane runs. Another
 * workflow, or a script only a release workflow calls, cannot change what CI
 * checks, and reaches no lane on its own account.
 */
const PIPELINE = ['.github/workflows/ci.yml', 'packages/ci-tools/**'];

type Verdict = Record<LaneName, boolean>;

/** Whether a file is a unit test, or what only the tests of the tools read: nothing is built from it. */
export const isTest = (file: string) => matchesAny(file, TESTS);

const inLane = (file: string, lane: Lane) =>
  matchesAny(file, lane.paths) &&
  (lane.tests || !isTest(file)) &&
  (!matchesAny(file, lane.except ?? []) || matchesAny(file, lane.keep ?? []));

/**
 * Which lanes a set of changed files lands in. `'all'` is a change whose
 * files cannot be listed (a first push, a manual run): every lane.
 */
export function matchLanes(files: readonly string[] | 'all'): Verdict {
  const all = files === 'all' || files.some((file) => matchesAny(file, PIPELINE) && !isTest(file));
  const verdict = {} as Verdict;
  for (const name of LANE_NAMES) {
    verdict[name] = all || files.some((file) => inLane(file, LANES[name]));
  }
  return verdict;
}

const REBUILT_BY_RELEASE: readonly LaneName[] = ['fleet', 'sdk'];

/**
 * The lanes a push to main runs. Build & Release builds the same commit's
 * clients and SDK package, and the pull request built them once already, so
 * those lanes are off.
 */
export function forPush(verdict: Verdict): Verdict {
  const out = { ...verdict };
  for (const name of REBUILT_BY_RELEASE) {
    out[name] = false;
  }
  return out;
}
