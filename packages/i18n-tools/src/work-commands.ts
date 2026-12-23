import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { confirm } from './confirm.ts';
import { type Context, known, primary } from './context.ts';
import { fill, markMachine, syncSet } from './edit.ts';
import { type CatalogSet, localesOf } from './set.ts';
import { syncQuietly } from './sync-command.ts';
import { type TodoEntry, todo } from './todo.ts';

const Translations = z.record(z.string(), z.record(z.string(), z.string()));

function todoFor(
  sets: readonly CatalogSet[],
  { locale, only, prefixes }: { locale: string; only?: string; prefixes: readonly string[] },
): Record<string, Record<string, TodoEntry>> {
  const reference = primary(sets).project.fallback;
  const work: Record<string, Record<string, TodoEntry>> = {};
  for (const set of sets) {
    if (only !== undefined && set.name !== only) {
      continue;
    }
    if (locale === set.project.source) {
      continue;
    }
    const entries = todo(set, locale, { reference, prefixes });
    if (Object.keys(entries).length > 0) {
      work[set.name] = entries;
    }
  }
  return work;
}

// The first `limit` messages across the sets, so a translator can take a
// language a sitting at a time.
function firstOf(
  work: Readonly<Record<string, Record<string, TodoEntry>>>,
  limit: number,
): Record<string, Record<string, TodoEntry>> {
  const taken: Record<string, Record<string, TodoEntry>> = {};
  let left = limit;
  for (const [set, entries] of Object.entries(work)) {
    const some = Object.entries(entries).slice(0, Math.max(left, 0));
    if (some.length > 0) {
      taken[set] = Object.fromEntries(some);
    }
    left -= some.length;
  }
  return taken;
}

export function todoCommand(context: Context, args: string[]): number {
  const { sets, print } = context;
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { set: { type: 'string' }, out: { type: 'string' }, limit: { type: 'string' } },
  });
  const [locale, ...prefixes] = positionals;
  const all = todoFor(sets, { locale: known(context, locale), only: values.set, prefixes });
  const work = values.limit === undefined ? all : firstOf(all, Number(values.limit));
  const text = JSON.stringify(work, null, 2);
  if (values.out === undefined) {
    print(text);
  } else {
    writeFileSync(values.out, `${text}\n`);
    const count = Object.values(work).reduce((sum, set) => sum + Object.keys(set).length, 0);
    print(`${count} messages to translate, written to ${values.out}`);
  }
  return 0;
}

interface Filling {
  locale: string;
  entries: Readonly<Record<string, string>>;
  machine?: boolean;
}

function fillSet({ print }: Context, set: CatalogSet, filling: Filling): number {
  const { locale, entries, machine } = filling;
  const { written, rejected } = fill(set, locale, entries);
  if (machine) {
    syncSet(set);
    markMachine(set, locale, written);
  }
  print(`${set.name}  ${locale}: ${written.length} written`);
  for (const key of rejected) {
    print(`${set.name}  ${locale}: ${key} is no message, left out`);
  }
  return rejected.length;
}

export function fillCommand(context: Context, args: string[]): number {
  const { sets } = context;
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { machine: { type: 'boolean' } },
  });
  const [locale, file] = positionals;
  if (locale === undefined || file === undefined) {
    throw new Error(`usage: ${context.bin} fill <locale> <file.json> [--machine]`);
  }
  const translations = Translations.parse(JSON.parse(readFileSync(file, 'utf8')));
  let refused = 0;
  for (const [name, entries] of Object.entries(translations)) {
    const set = sets.find((candidate) => candidate.name === name);
    if (!set) {
      throw new Error(`${file} names "${name}", which is no set of this workspace`);
    }
    refused += fillSet(context, set, { locale, entries, machine: values.machine });
  }
  syncQuietly(context);
  return refused === 0 ? 0 : 1;
}

/** `confirm <locale> [prefix...]`: the translations hold as they read, the
 *  outdated ones and the ones a machine wrote. */
export function confirmCommand(context: Context, args: string[]): number {
  const { sets, print } = context;
  const { positionals } = parseArgs({ args, allowPositionals: true });
  const [locale, ...prefixes] = positionals;
  const target = known(context, locale);
  let total = 0;
  for (const set of sets) {
    if (target === set.project.source || !localesOf(set).includes(target)) {
      continue;
    }
    const confirmed = confirm(set, target, { prefixes });
    for (const key of confirmed) {
      print(`${set.name}  ${target}: ${key} holds`);
    }
    total += confirmed.length;
  }
  if (total === 0) {
    print('Nothing outdated or unreviewed to confirm.');
  }
  return 0;
}
