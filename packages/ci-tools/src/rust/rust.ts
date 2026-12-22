import { parseArgs } from 'node:util';
import { auditModules } from './rust-audit';
import { clippy } from './rust-clippy';
import { measuredTests } from './rust-coverage';
import { testPart } from './rust-scope';
import { componentTests } from './rust-wasm-tests';
import { chosen, type Workspace } from './rust-workspaces';

type Verb = (list: readonly Workspace[], part: string | undefined) => Promise<void>;

const VERBS = new Map<string | undefined, Verb>([
  ['clippy', clippy],
  ['test', (list, part) => measuredTests(list, testPart(part))],
  ['wasm-test', componentTests],
  ['audit', auditModules],
]);

export async function main(argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { only: { type: 'string' }, part: { type: 'string' } },
  });
  const list = chosen(values.only);
  const run = VERBS.get(positionals[0]);
  if (!run) {
    throw new Error(
      `usage: bun run ci rust <clippy|test|wasm-test|audit> [--only id,id] [--part core|host]`,
    );
  }
  await run(list, values.part);
}
