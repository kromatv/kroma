import { parseArgs } from 'node:util';
import { $ } from 'bun';
import { z } from 'zod';
import { summary, warning } from '../github/actions';
import { type Entry, stale } from './cache-entries';

const Entries = z.array(
  z.object({ id: z.number().int(), key: z.string().nonempty(), createdAt: z.string() }),
);

async function list(prefix: string): Promise<Entry[]> {
  const answer = await $`gh cache list --key ${prefix} --limit 100 --json id,key,createdAt`.quiet();
  return Entries.parse(answer.json());
}

async function retire(prefix: string, keep: number): Promise<Entry[]> {
  const gone = stale(await list(prefix), keep);
  for (const entry of gone) {
    await $`gh cache delete ${entry.id}`.quiet();
  }
  return gone;
}

function reason(error: unknown): string {
  const said = error instanceof Error && 'stderr' in error ? String(error.stderr).trim() : '';
  return said || String(error);
}

/** `ci cache prune --prefix <key-prefix> [--keep N]`. A cleanup GitHub refuses
 *  is a warning: the next run retires what this one left. */
export async function main(argv: string[]): Promise<void> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { prefix: { type: 'string' }, keep: { type: 'string', default: '1' } },
  });
  if (positionals[0] !== 'prune' || !values.prefix) {
    throw new Error('usage: bun run ci cache prune --prefix <key-prefix> [--keep N]');
  }
  try {
    const gone = await retire(values.prefix, Number(values.keep));
    const lines = gone.map((e) => `- ${e.key}`).join('\n');
    summary(
      `### Cache (\`${values.prefix}*\`)\n\n${gone.length} entr${gone.length === 1 ? 'y' : 'ies'} retired\n${lines}`,
    );
  } catch (error) {
    warning(`old ${values.prefix}* caches were not retired: ${reason(error)}`);
  }
}
