import { parseArgs } from 'node:util';
import { type Context, known, primary } from './context.ts';
import { writeNote } from './notes.ts';
import type { CatalogSet } from './set.ts';
import { translate, type TranslateOptions, type Translator } from './translate.ts';

/** `translate <locale> [prefix...]`: fill what a language lacks through a
 *  translator, Claude Code unless a test hands another. */
export async function translateCommand(
  context: Context,
  args: string[],
  translator?: Translator,
): Promise<number> {
  const { sets, print } = context;
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      set: { type: 'string' },
      limit: { type: 'string' },
      batch: { type: 'string' },
      model: { type: 'string' },
    },
  });
  const [locale, ...prefixes] = positionals;
  if (locale === undefined) {
    throw new Error(`usage: ${context.bin} translate <locale> [prefix...]`);
  }
  known(context, locale);
  const ask = translator ?? (await import('./claude-code.ts')).claudeCodeTranslator(values.model);
  const options: TranslateOptions = {
    reference: primary(sets).project.fallback,
    prefixes,
    limit: numberOf(values.limit),
    batch: numberOf(values.batch),
  };
  const asked = (set: CatalogSet) => values.set === undefined || set.name === values.set;
  let refusals = 0;
  for (const set of sets.filter(asked)) {
    if (locale !== set.project.source) {
      refusals += await translateSet(context, set, { locale, ask, options });
    }
  }
  print(`Read them, then: ${context.bin} confirm ${locale}`);
  return refusals === 0 ? 0 : 1;
}

function numberOf(value: string | undefined): number | undefined {
  return value === undefined ? undefined : Number(value);
}

interface Order {
  locale: string;
  ask: Translator;
  options: TranslateOptions;
}

async function translateSet(
  { print }: Context,
  set: CatalogSet,
  { locale, ask, options }: Order,
): Promise<number> {
  const { refused } = await translate(set, locale, ask, {
    ...options,
    onBatch: (written, total) => print(`${set.name}  ${locale}: ${written} of ${total}`),
  });
  for (const { key, why } of refused) {
    print(`${set.name}  ${locale}: ${key} ${why}, left out`);
  }
  return refused.length;
}

/** `note <key|prefix.|*> "<text>"`: tell translators about a message. */
export function noteCommand(context: Context, args: string[]): number {
  const { positionals } = parseArgs({ args, allowPositionals: true });
  const [about, text] = positionals;
  if (about === undefined || text === undefined) {
    throw new Error(`usage: ${context.bin} note <key | prefix. | *> "<text>"`);
  }
  writeNote(primary(context.sets), about, text);
  context.print(text === '' ? `Note on ${about} removed.` : `Note on ${about} written.`);
  return 0;
}
