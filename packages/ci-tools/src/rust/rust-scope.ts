/** A slice of the server's tests: the ones that repackage films, the ones that run WebAssembly
 *  components, or the rest. */
export type TestPart = 'core' | 'media' | 'host';

const PARTS: readonly TestPart[] = ['core', 'media', 'host'];

/** The server's crates that read a film and repackage it. */
export const MEDIA_CRATES = ['kroma-media', 'kv1', 'kv1-sound', 'kv1-shrink', 'kv1-subtitles'];

/** The server's crates that build and run WebAssembly components. */
export const HOST_CRATES = [
  'kroma-module-supervisor',
  'kroma-wasm-host',
  'kroma-module-audit',
  'kroma-wasm-test-runner',
];

const each = (flag: string, crates: readonly string[]) => crates.flatMap((crate) => [flag, crate]);

const SCOPES: Readonly<Record<TestPart, readonly string[]>> = {
  core: ['--workspace', ...each('--exclude-from-test', [...MEDIA_CRATES, ...HOST_CRATES])],
  media: each('-p', MEDIA_CRATES),
  host: each('-p', HOST_CRATES),
};

/** The packages cargo is pointed at: every one of the server's, or the ones of `part`. */
export const scope = (part?: TestPart): readonly string[] =>
  part === undefined ? ['--workspace'] : SCOPES[part];

/** `--part` as given, or the whole server when it is absent. */
export function testPart(value: string | undefined): TestPart | undefined {
  if (value === undefined) {
    return undefined;
  }
  const part = PARTS.find((known) => known === value);
  if (part === undefined) {
    throw new Error(`--part is one of ${PARTS.join(', ')}, not '${value}'`);
  }
  return part;
}
