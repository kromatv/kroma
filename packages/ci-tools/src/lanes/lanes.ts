import { matchesAny } from '../glob';

interface Lane {
  paths: readonly string[];
  except?: readonly string[];
  tests?: true;
  keep?: readonly string[];
}

const PROSE = ['**/*.md', 'docs/**', '.claude/**', 'LICENSE'];

const TESTS = ['**/*.test.{ts,tsx}', 'packages/{ci-tools,cli}/**/*.fixture.ts'];

const TOOLS = 'packages/ci-tools/**';

const WORKFLOW = '.github/workflows/ci.yml';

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
  js: {
    paths: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,json,css}', ...INSTALL],
    except: PROSE,
    tests: true,
  },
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
    except: [...PROSE, TOOLS],
  },
  android: {
    paths: [
      'clients/tv-native/**',
      'packages/{lan-beacon,lan-reach,media3-ffmpeg}/**',
      'packages/gl-film/{android,common}/**',
      'packages/gl-film/*.json',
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
      'packages/gl-film/{ios/**,common/**,*.podspec,*.json}',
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
      'packages/gl-film/{ios/**,common/**,*.podspec,*.json}',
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
  sdk: {
    paths: [
      'packages/{cli,client,core,i18n,module-sdk,registry,spatial-nav,ui}/**',
      'packages/ci-tools/src/sdk/**',
      'docs/modules/breaking-changes.md',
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
    except: [...PROSE, TOOLS],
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

/** The tools the other workflows run, and the SDK's, which has a lane of its own. */
const ELSEWHERE = [
  'packages/ci-tools/src/{app-store,audit,channels,notes,npm,play-store,release,schema,sdk,testflight}/**',
];

type Verdict = Record<LaneName, boolean>;

/** Whether a file is a unit test, or what only the tests of the tools read: nothing is built from it. */
export const isTest = (file: string) => matchesAny(file, TESTS);

/** Whether a change to a file rewires this pipeline, so every lane runs. */
export const isPipeline = (file: string) =>
  file === WORKFLOW || (matchesAny(file, [TOOLS]) && !matchesAny(file, ELSEWHERE) && !isTest(file));

const inLane = (file: string, lane: Lane) =>
  matchesAny(file, lane.paths) &&
  (lane.tests || !isTest(file)) &&
  (!matchesAny(file, lane.except ?? []) || matchesAny(file, lane.keep ?? []));

/** Lanes whose jobs call nothing of the pipeline's tools. */
const PLAIN: ReadonlySet<LaneName> = new Set(['android', 'ios', 'tvos']);

const opens = (file: string, name: LaneName) =>
  inLane(file, LANES[name]) || file === WORKFLOW || (isPipeline(file) && !PLAIN.has(name));

/**
 * Which lanes a set of changed files lands in. `'all'` is a change whose
 * files cannot be listed (a first push, a manual run): every lane.
 */
export function matchLanes(files: readonly string[] | 'all'): Verdict {
  const verdict = {} as Verdict;
  for (const name of LANE_NAMES) {
    verdict[name] = files === 'all' || files.some((file) => opens(file, name));
  }
  return verdict;
}

const REBUILT_BY_RELEASE: readonly LaneName[] = ['fleet', 'sdk'];

const ARCHIVED_BY_RELEASE: readonly LaneName[] = ['ios', 'tvos'];

const COMPILER_CACHE_KEY = ['bun.lock', 'patches/**'];

/**
 * The lanes a push to main runs. Build & Release builds the same commit's
 * clients and SDK package, and the pull request built them once already, so
 * those lanes are off. It archives the Apple apps too: their compile runs only
 * when the packages change, to save the compiler cache the pull requests read.
 */
export function forPush(files: readonly string[] | 'all'): Verdict {
  const out = matchLanes(files);
  const packagesChanged =
    files === 'all' || files.some((file) => matchesAny(file, COMPILER_CACHE_KEY));
  for (const name of REBUILT_BY_RELEASE) {
    out[name] = false;
  }
  for (const name of ARCHIVED_BY_RELEASE) {
    out[name] = packagesChanged;
  }
  return out;
}
