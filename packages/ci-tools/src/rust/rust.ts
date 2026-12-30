import { parseArgs } from 'node:util';
import { clippy } from './rust-clippy';
import { measuredTests } from './rust-coverage';
import { testPart } from './rust-scope';

type Verb = (part: string | undefined) => Promise<void>;

const VERBS = new Map<string | undefined, Verb>([
  ['clippy', clippy],
  ['test', (part) => measuredTests(testPart(part))],
]);

export async function main(argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { part: { type: 'string' } },
  });
  const run = VERBS.get(positionals[0]);
  if (!run) {
    throw new Error('usage: bun run ci rust <clippy|test> [--part core|media|host]');
  }
  await run(values.part);
}
