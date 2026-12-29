import { readFileSync } from 'node:fs';
import { $ } from 'bun';
import { z } from 'zod';
import { summary, warning } from '../github/actions';
import type { Leg } from '../lanes/module-legs';
import { oneByOne } from '../one-by-one';
import { parseCommit } from '../release/commits';
import { SDK } from './manifest';
import { tarballIn } from './smoke-author';

const COMMANDS: Readonly<Record<Leg, readonly (readonly string[])[]>> = {
  pages: [
    ['check', '--no-rust'],
    ['test', '--no-rust'],
  ],
  crates: [
    ['check', '--no-ts'],
    ['cargo', 'test'],
  ],
  components: [['test', '--component']],
  audit: [['audit']],
};

const Titled = z
  .object({
    pull_request: z.object({ title: z.string().max(1024) }).optional(),
    head_commit: z.object({ message: z.string() }).nullish(),
  })
  .transform((event) => event.pull_request?.title ?? event.head_commit?.message ?? '');

/** Whether the change a run is for says in its title that it breaks something. */
export function saysItBreaks(env: NodeJS.ProcessEnv = process.env): boolean {
  if (!env.GITHUB_EVENT_PATH) {
    return false;
  }
  const [subject, ...body] = Titled.parse(
    JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')),
  ).split('\n');
  return parseCommit('', subject ?? '', body.join('\n'))?.breaking === true;
}

export interface ModuleChecks {
  leg: Leg;
  /** A checkout of kromatv/modules. */
  dir: string;
  /** Where the SDK was staged. */
  out: string;
}

async function passesOn(sdk: string, { leg, dir }: ModuleChecks): Promise<boolean> {
  console.log(`\n=== kromatv/modules, ${leg}, on ${sdk}`);
  await $`bun add --exact --ignore-scripts ${SDK}@${sdk}`.cwd(dir);
  const codes = await oneByOne(
    COMMANDS[leg],
    async (args) => (await $`bun run kroma ${args}`.cwd(dir).nothrow()).exitCode,
  );
  return codes.every((code) => code === 0);
}

/** Runs one of kromatv/modules' checks on the staged SDK. It fails only for what
 *  this change broke without saying so: not when its title says it breaks
 *  something, nor when the last SDK of main fails too. */
export async function checkModules(checks: ModuleChecks): Promise<void> {
  if (await passesOn(tarballIn(checks.out), checks)) {
    summary(`kromatv/modules passes on this SDK (${checks.leg})`);
    return;
  }
  if (saysItBreaks()) {
    warning(`kromatv/modules has to follow this break (${checks.leg})`);
    return;
  }
  if (!(await passesOn('canary', checks))) {
    warning(`kromatv/modules fails on the SDK of main too (${checks.leg})`);
    return;
  }
  throw new Error(
    `kromatv/modules passes on the SDK of main and fails on this one (${checks.leg}): ` +
      'keep what it uses, or say in the title that this breaks it, with a `!`',
  );
}
