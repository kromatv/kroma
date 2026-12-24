/** The crates a module links, then the host `kroma audit` runs it on, closed
 *  over their dependencies on each other. */
export const CLOSURE = [
  'kroma',
  'kroma-macros',
  'kroma-module-sdk',
  'kroma-module-runtime',
  'kroma-module-host',
  'kroma-module-manifest',
  'kroma-module-macros',
  'kroma-module-wire',
  'kroma-media',
  'kroma-sqlite',
  'kroma-sqlite-guest',
  'kroma-http',
  'kroma-i18n',
  'kroma-primitives',
  'kroma-testing',
  'kroma-egress',
  'kroma-wasm-host',
  'kroma-module-supervisor',
  'kroma-module-audit',
] as const;

const VENDORED: ReadonlySet<string> = new Set(CLOSURE);

export const isVendored = (crate: string): boolean => VENDORED.has(crate);
