/** The crates a module links, closed over their dependencies on each other. */
export const LINKED = [
  'kroma',
  'kroma-macros',
  'kroma-module-sdk',
  'kroma-module-runtime',
  'kroma-module-host',
  'kroma-module-manifest',
  'kroma-module-macros',
  'kroma-module-wire',
  'kroma-media',
  'kv1',
  'kv1-sound',
  'kv1-shrink',
  'kv1-subtitles',
  'kroma-sqlite',
  'kroma-sqlite-guest',
  'kroma-http',
  'kroma-i18n',
  'kroma-primitives',
  'kroma-testing',
  'kroma-domain',
  'kroma-db',
  'kroma-requests',
] as const;

/** Every crate the SDK carries: the ones a module links, then the hosts `kroma
 *  audit` and `kroma test --component` run it on. */
export const CLOSURE = [
  ...LINKED,
  'kroma-egress',
  'kroma-wasm-host',
  'kroma-module-supervisor',
  'kroma-module-audit',
  'kroma-wasm-test-runner',
] as const;

const VENDORED: ReadonlySet<string> = new Set(CLOSURE);

export const isVendored = (crate: string): boolean => VENDORED.has(crate);
