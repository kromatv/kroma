import { parseArgs } from 'node:util';

export interface Scope {
  paths: string[];
  lcov: string[];
}

/** What a report covers: the paths to narrow the source list to, and any lcov report beyond the two default ones. */
export function parseScope(argv: string[]): Scope {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { lcov: { type: 'string', multiple: true } },
  });
  return { paths: positionals, lcov: values.lcov ?? [] };
}

export interface GateScope {
  base: string;
  lcov: string[];
}

/** What the merge gate measures against: `--base <ref>`, `origin/main` without one, and any extra lcov report. */
export function parseGateScope(argv: string[]): GateScope {
  const { values } = parseArgs({
    args: argv,
    options: { base: { type: 'string' }, lcov: { type: 'string', multiple: true } },
  });
  return { base: values.base ?? 'origin/main', lcov: values.lcov ?? [] };
}

export interface MutationScope {
  paths: string[];
  changed: boolean;
  base: string;
  extra: string[];
}

function changedScope(rest: readonly string[]): MutationScope {
  const [flag, ref, ...after] = rest;
  if (flag === '--base' && ref !== undefined) {
    return { paths: [], changed: true, base: ref, extra: after };
  }
  return { paths: [], changed: true, base: 'origin/main', extra: [...rest] };
}

/**
 * What a mutation run covers: the paths before the first option, or with
 * `--changed [--base <ref>]` the lines the branch changed against that ref,
 * `origin/main` without one. Every later argument goes to mutator as it is.
 */
export function parseMutationScope(argv: readonly string[]): MutationScope {
  const [first, ...rest] = argv;
  if (first === '--changed') {
    return changedScope(rest);
  }
  const options = argv.findIndex((arg) => arg.startsWith('-'));
  const end = options === -1 ? argv.length : options;
  if (end === 0) {
    throw new Error(
      'usage: bun run quality:mutate <path ...> | --changed [--base <ref>] [mutator options]',
    );
  }
  return { paths: argv.slice(0, end), changed: false, base: 'origin/main', extra: argv.slice(end) };
}
