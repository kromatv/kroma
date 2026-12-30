import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiledForTests } from '@kromatv/bundler/compiled-for-tests';
import { gitHistory } from '@kromatv/bundler/git-history';
import { kromaMdx } from '@kromatv/bundler/mdx';
import { propDocs } from '@kromatv/bundler/props-docs';
import { reactCompiler } from '@kromatv/bundler/react-compiler';
import { WEB_EXTENSIONS } from '@kromatv/bundler/rnw';
import { storyCode } from '@kromatv/bundler/story-code';
import { kromaCatalogs } from '@kromatv/core/vite';
import { kromaModule } from '@kromatv/module-sdk/vite';
import { kromaBoundStyles, kromaNames } from '@kromatv/ui/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';
import { examplePlugin } from './apps/www/vite/example.ts';
import { ShardByCost } from './packages/ci-tools/src/checks/shard-by-cost.ts';

const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const plugins = () => [
  // Real prop docs (not a stub) - the only way stories.web.ts can be imported
  // under the runner at all.
  propDocs({ tsconfig: dir('./packages/ui/tsconfig.json') }),
  storyCode({ tsconfig: dir('./packages/ui/tsconfig.json'), repo: dir('.') }),
  // Real history too, for the same reason: the kit's own source binding imports
  // the virtual module the plugin serves.
  gitHistory({ repo: dir('.'), root: 'packages/ui/src' }),
  // A story's prose is a `.docs.mdx`, which the runner has to compile like a
  // shell does.
  kromaMdx(),
  // Without this, `defineModule({ ... })` throws "no manifest" on import: a
  // module's entry file imports neither its manifest nor its locales.
  kromaModule(),
  // A component under test gets the namespaces its keys name, synchronously.
  kromaCatalogs({ eager: true }),
  // The site's developer page shows the CLI's example module, file by file.
  examplePlugin(),
  // A component under test follows its styling root, as it does in every shell.
  kromaBoundStyles({ repoRoot: dir('.') }),
];

// Shared by both projects below: they differ only in which half of a platform
// split wins.
const alias = [
  { find: /^#admin\//, replacement: dir('./packages/admin/src/') },
  { find: /^#app\//, replacement: dir('./packages/app/src/') },
  { find: /^#tv\//, replacement: dir('./packages/tv/src/') },
  { find: /^#ui\//, replacement: dir('./packages/ui/src/') },
  { find: /^#web\//, replacement: dir('./clients/web/src/') },
  // @kromatv/ui is written against React Native, which under the test runner
  // (as in every browser target) resolves to react-native-web.
  { find: /^react-native$/, replacement: 'react-native-web' },
  // Mirrors packages/bundler/src/rnw.ts.
  { find: /^@tabler\/icons-react-native$/, replacement: '@tabler/icons-react' },
  { find: /^expo$/, replacement: 'expo-modules-core' },
  // workerd's own module. The stand-in throws exactly as the platform's absence
  // does unless a test names the ambient bindings on `globalThis.KROMA_WORKERD`.
  {
    find: /^cloudflare:workers$/,
    replacement: dir('./packages/site-kit/test/cloudflare-workers.ts'),
  },
  // expo-router ships it as CommonJS that requires React Native by name, past
  // the alias above. The stand-in holds the few parts the phone app reads.
  {
    find: /^expo-router\/react-navigation$/,
    replacement: dir('./clients/mobile/test/react-navigation.ts'),
  },
  // What the phone app draws with its native libraries, on a screen with no notch.
  {
    find: /^react-native-safe-area-context$/,
    replacement: dir('./clients/mobile/test/safe-area-context.ts'),
  },
  {
    find: /^react-native-reanimated$/,
    replacement: dir('./clients/mobile/src/lib/reanimated.fixture.ts'),
  },
  {
    find: /^react-native-worklets$/,
    replacement: dir('./clients/mobile/src/lib/worklets.fixture.ts'),
  },
  {
    find: /^@gorhom\/bottom-sheet$/,
    replacement: dir('./clients/mobile/src/components/ui/drawer.fixture.tsx'),
  },
];

// bun installs per workspace, so a renderer test can otherwise end up with
// @testing-library's React and the component's React being two different
// physical copies ("Invalid hook call"). Collapse them onto the root install.
const dedupe = ['react', 'react-dom', 'react-native-web'];

// zod: force Vite's `import` condition (built index.js) over Bun's
// `@zod/source` condition (raw TS, whose `z` export is undefined here).
// React Native packages must be inlined, not externalised: an externalised
// dep is loaded by Node directly, bypassing the `react-native` ->
// `react-native-web` alias and hitting Flow source.
const server = { deps: { inline: ['zod', /react-native/, /@tabler\/icons-react-native/] } };

// jsdom only provides localStorage on a real origin; on the default
// about:blank the origin is opaque and the property is undefined.
const environmentOptions = { jsdom: { url: 'http://localhost/' } };

const pool = 'threads';

// @testing-library only auto-installs its unmount-after-each-test hook when
// the runner exposes globals, which this project does not.
const setupFiles = [dir('./vitest.setup.ts')];

// Every workspace, at the four places a test is allowed to live: the package
// root (`@kromatv/lan-beacon`, whose entry point IS its root), its source tree,
// and the trees beside it (`worker/`, `host/`, `bundler/`, `vite/`, `audit/`,
// `scripts/`, `plugin/`, `plugins/`).
// A client's native module is tested in its own folder, beside its sources.
const include = [
  '{apps,packages,clients}/*/*.test.ts',
  '{apps,packages,clients}/*/{src,worker,host,bundler,vite,audit,scripts,plugin,plugins}/**/*.test.{ts,tsx}',
  'clients/*/modules/*/*.test.ts',
  'modules/*/ui/src/**/*.test.{ts,tsx}',
  '{.github/scripts,server}/*.test.ts',
];

// Same roots, spelled `*.native.test.*`; derived rather than duplicated so
// the two projects cannot drift apart in coverage.
const nativeInclude = include.map((p) => p.replace('*.test.', '*.native.test.'));

// The kit audit is its own project because it measures what a component costs to
// re-render, with its library installed before React loads.
const auditInclude = [
  'packages/ui/audit/**/*.test.{ts,tsx}',
  'packages/react-audit/src/**/*.test.{ts,tsx}',
  'packages/*/src/**/*.compiled.test.{ts,tsx}',
];

const MOCKS = /\bvi\.(?:do)?[mM]ock\(/;

const SOURCES = ['*.test.ts', '*.test.tsx', '*.fixture.ts', '*.fixture.tsx'];

const run = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, { cwd: dir('.'), encoding: 'utf8' });

const sources = run('git', ['ls-files', '--cached', '--others', '--exclude-standard', ...SOURCES])
  .split('\n')
  .filter((file) => file !== '' && existsSync(dir(`./${file}`)));

const mocks = (file: string) => MOCKS.test(readFileSync(dir(`./${file}`), 'utf8'));

const isTest = (file: string) => file.includes('.test.');
const testFiles = sources.filter(isTest);
const mockingFixtures = sources.filter((file) => !isTest(file) && mocks(file));

const FIXTURE = /from '([^']+\.fixture)(?:\.tsx?)?'/g;

const fixturesOf = (file: string) =>
  [...readFileSync(dir(`./${file}`), 'utf8').matchAll(FIXTURE)].map(([, spec = '']) =>
    spec.startsWith('.') ? join(dirname(file), spec) : spec.replace(/^#[^/]+/, 'src'),
  );

const mocking = testFiles.filter(
  (file) =>
    mocks(file) ||
    fixturesOf(file).some((path) => mockingFixtures.some((f) => f.includes(`${path}.ts`))),
);
const sharing = testFiles.filter((file) => !mocking.includes(file));

// The runner tries every pattern on every path, and takes none past 64 KB.
const FILES_IN_A_PATTERN = 500;

const patternsOf = (files: string[]) =>
  Array.from({ length: Math.ceil(files.length / FILES_IN_A_PATTERN) }, (_, at) => {
    const from = at * FILES_IN_A_PATTERN;
    return `{${files.slice(from, from + FILES_IN_A_PATTERN).join(',')}}`;
  });

const webExclude = [...configDefaults.exclude, '**/*.native.test.*', ...auditInclude];

const uncountedOnceCompiled = (): Plugin => ({
  name: 'kroma:uncounted-once-compiled',
  enforce: 'post',
  transform: (code) =>
    code.includes('react/compiler-runtime')
      ? { code: `/* istanbul ignore file */${code}`, map: null }
      : null,
});

interface Files {
  name: string;
  environment: 'jsdom' | 'node';
  include: string[];
  exclude: string[];
}

const shared = (files: Files) => ({ ...files, isolate: false });

const isolated = (files: Files) => ({ ...files, sequence: { groupOrder: 1 } });

// A `.test.tsx` draws, so it has a page to draw on. A `.test.ts` has none: one
// that needs it opts in with `// @vitest-environment jsdom`.
const halves = [
  { suffix: '', environment: 'node', others: '**/*.test.tsx' },
  { suffix: '-page', environment: 'jsdom', others: '**/*.test.ts' },
] as const;

const projects = (name: string, included: string[], excluded: string[]) =>
  halves.flatMap(({ suffix, environment, others }) => {
    const files = { name: `${name}${suffix}`, environment, include: included };
    const left = [...excluded, others];
    return [
      shared({ ...files, exclude: [...left, ...patternsOf(mocking)] }),
      isolated({
        ...files,
        name: `${files.name}-isolated`,
        exclude: [...left, ...patternsOf(sharing)],
      }),
    ];
  });

const webProject = (files: ReturnType<typeof shared | typeof isolated>) => ({
  plugins: [...plugins(), ...compiledForTests()],
  // `.web.*` wins over the plain file, mirroring the shells' Vite config.
  resolve: { alias, extensions: WEB_EXTENSIONS, dedupe },
  test: { pool, environmentOptions, setupFiles, server, ...files },
});

const nativeAlias = [
  // @kromatv/client discovers its domains per bundler: `discover.web.ts`
  // is Vite's glob, `discover.ts` is Metro's `require.context`, which
  // the runner has not got. This project resolves the plain file, so
  // point it at the Vite half rather than shim a bundler global.
  {
    find: /^\.\/api\/discover$/,
    replacement: dir('./packages/client/src/api/discover.web.ts'),
  },
  // react-native-svg cannot load under react-native-web here, and Tabler
  // already draws as DOM in this universe, so the kit's own vectors do too.
  {
    find: /^(?:#ui|\.)\/lib\/host\/svg\.component$/,
    replacement: dir('./packages/ui/src/lib/host/svg.component.web.tsx'),
  },
  {
    find: /^#ui\/lib\/icons\/path-glyph$/,
    replacement: dir('./packages/ui/src/lib/icons/path-glyph.web.tsx'),
  },
  // The platform's own view and text, which only a device has.
  {
    find: /^#ui\/lib\/host\/native-host$/,
    replacement: dir('./packages/ui/src/lib/host/native-host.web.ts'),
  },
  // React Native ships both as Flow source, past the `react-native` alias.
  {
    find: /^#ui\/lib\/press\/press-host\.hook$/,
    replacement: dir('./packages/ui/test/press-host.hook.tsx'),
  },
  {
    find: /^react-native\/Libraries\/Animated\/createAnimatedComponent$/,
    replacement: dir('./packages/ui/test/create-animated-component.ts'),
  },
];

// Metro's precedence: `.native.*` first, then the plain file; `.web.*` is never
// consulted unless named outright. Derived from the web list so an extension
// can't be added to one universe and forgotten in the other.
const nativeProject = (files: ReturnType<typeof shared | typeof isolated>) => ({
  plugins: [...plugins(), ...compiledForTests()],
  resolve: {
    alias: [...nativeAlias, ...alias],
    extensions: [
      '.native.tsx',
      '.native.ts',
      ...WEB_EXTENSIONS.filter((e) => !e.startsWith('.web.')),
    ],
    dedupe,
  },
  test: { pool, environmentOptions, setupFiles, server, ...files },
});

export default defineConfig({
  test: {
    globalSetup: [dir('./vitest.global.ts')],
    sequence: { sequencer: ShardByCost },
    // This repo has two resolution universes (web precedence vs. Metro
    // precedence), and a `.web` twin is unreachable at any specifier from
    // whichever universe doesn't own its half.
    projects: [
      ...projects('web', include, webExclude).map(webProject),
      ...projects('native', nativeInclude, configDefaults.exclude).map(nativeProject),
      {
        plugins: [
          ...plugins(),
          kromaNames({ repoRoot: dir('.') }),
          reactCompiler(),
          react(),
          uncountedOnceCompiled(),
        ],
        resolve: { alias, extensions: WEB_EXTENSIONS, dedupe },
        test: {
          name: 'audit',
          pool,
          environment: 'jsdom',
          environmentOptions,
          // The audit library FIRST: React reads the devtools hook it installs
          // once, when the renderer initialises, so it has to be in place before
          // react-dom is imported by anything.
          setupFiles: [dir('./packages/react-audit/src/index.ts'), ...setupFiles],
          include: auditInclude,
          server,
        },
      },
    ],
    coverage: {
      // v8 needs node:inspector coverage APIs Bun doesn't implement.
      provider: 'istanbul',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      // Without this, a file no test imports is absent from the report rather
      // than reported at zero, so the local number reads far higher than the
      // one Sonar computes over the same tree. `.tsx` is left out because
      // sonar.coverage.exclusions leaves it out, and the two must agree.
      // Deliberately no `all`: the report covers what the tests loaded, and
      // SONAR is what measures the tree. Instrumenting every file here produces
      // a third number that matches neither this one nor Sonar's, because
      // Sonar's scope is `sonar.sources` minus `sonar.exclusions`, a far larger
      // list than the coverage exclusions and one that would have to be
      // duplicated here to agree.
    },
  },
});
