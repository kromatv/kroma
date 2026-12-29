import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { root } from '../root';
import { runVerb, type Verb } from '../verbs';
import { breaks } from './breaks/breaks-command';
import { targetBranch } from './breaks/releases';
import { checkModules } from './module-checks';
import { LEGS } from '../lanes/module-legs';
import { smoke } from './smoke';
import { stage } from './stage';

const DEFAULT_OUT = join(root, 'dist', 'sdk');

async function runStage(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      version: { type: 'string' },
      out: { type: 'string', default: DEFAULT_OUT },
    },
  });
  const version = values.version ?? process.env.VERSION;
  if (!version) {
    throw new Error('sdk stage: --version X.Y.Z is required (or VERSION)');
  }
  console.log(`staged ${await stage({ version, out: values.out ?? DEFAULT_OUT })}`);
}

async function runSmoke(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      out: { type: 'string', default: DEFAULT_OUT },
      'no-rust': { type: 'boolean', default: false },
    },
  });
  await smoke({ out: values.out ?? DEFAULT_OUT, rust: !values['no-rust'] });
}

async function runBreaks(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      out: { type: 'string', default: DEFAULT_OUT },
      ref: { type: 'string', default: targetBranch(process.env) },
    },
  });
  await breaks(values);
}

async function runModules(argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      dir: { type: 'string', default: join(root, '..', 'modules') },
      out: { type: 'string', default: DEFAULT_OUT },
    },
  });
  const leg = LEGS.find((known) => known === positionals[0]);
  if (leg === undefined) {
    throw new Error(`usage: bun run ci sdk modules <${LEGS.join('|')}> [--dir DIR] [--out DIR]`);
  }
  await checkModules({ leg, dir: values.dir, out: values.out });
}

const VERBS: ReadonlyMap<string, Verb> = new Map([
  ['stage', runStage],
  ['breaks', runBreaks],
  ['smoke', runSmoke],
  ['modules', runModules],
]);

export function main(argv: string[]): Promise<void> {
  return runVerb(VERBS, 'usage: bun run ci sdk <stage|breaks|smoke|modules> [options]', argv);
}
