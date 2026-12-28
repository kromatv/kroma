import { parseArgs } from 'node:util';
import type { Context } from './context.ts';
import { readFlags, type Stage, writeFlags } from './list.ts';
import { variantOf, writeRust } from './rust.ts';
import { type Words, type WordsByLanguage, writeWords } from './words.ts';

const USAGE = `usage: bun run flags new <key> "<name>" "<what it does>"
                             [--fr "<nom>" --fr-hint "<ce que cela fait>"] [--released]`;

interface Draft {
  key: string;
  words: WordsByLanguage;
  stage: Stage;
}

function keyFrom(name: string): string {
  const [first = '', ...rest] = name.match(/[A-Za-z0-9]+/g) ?? [];
  return `${first.toLowerCase()}${rest.map((word) => variantOf(word.toLowerCase())).join('')}`;
}

function answered({ ask }: Context, given: string | undefined, question: string): string {
  const answer = given ?? ask(question);
  if (!answer) {
    throw new Error(USAGE);
  }
  return answer;
}

function french({ ask }: Context, given: Partial<Words>): Words | null {
  const name = given.name ?? ask('Its name in French, or nothing to leave it for later:');
  const hint = name && (given.hint ?? ask('What it does, in French:'));
  return name && hint ? { name, hint } : null;
}

function draftFrom(context: Context, args: string[]): Draft {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      fr: { type: 'string' },
      'fr-hint': { type: 'string' },
      released: { type: 'boolean', default: false },
    },
  });
  const [given, givenName, givenHint] = positionals;
  const name = answered(context, givenName, 'Its name, as an owner reads it:');
  const hint = answered(context, givenHint, 'What it does, in one sentence:');
  const key = given ?? context.ask('Its key in the code:', keyFrom(name)) ?? keyFrom(name);
  const fr = french(context, { name: values.fr, hint: values['fr-hint'] });
  return {
    key,
    words: { [context.set.project.source]: { name, hint }, ...(fr && { fr }) },
    stage: values.released ? 'released' : 'beta',
  };
}

function howToUse({ key, stage, words }: Draft): string {
  const flag = `Flag::${variantOf(key)}`;
  const start =
    stage === 'released'
      ? 'It is on for everyone until an owner turns it off.'
      : 'It is off until an owner turns it on, and on for everyone in `bun run dev`.';
  const left = words['fr'] ? 'the other languages' : 'French and the other languages';
  return `${key} is ready. ${start}

  In an app     useFlag('${key}')
                <Feature flag="${key}">…</Feature>
  On the server flags::is_on(&state, ${flag}, &user)
                flags::is_offered(&state, ${flag})
                flags::behind(state, ${flag}, routes)

Left to do: ask for it somewhere, and write flags.${key} and its Hint in ${left}
(bun run i18n todo <language> flags.).`;
}

/** Creates a flag everywhere it has to exist: the list, the server's enum and
 *  its words. What the command line leaves out is asked for. */
export function newCommand(context: Context, args: string[]): number {
  const { root, set, print } = context;
  const draft = draftFrom(context, args);
  const flags = readFlags(root);
  if (flags[draft.key]) {
    throw new Error(`${draft.key} already exists`);
  }
  const next = { ...flags, [draft.key]: draft.stage };
  writeFlags(root, next);
  writeRust(root, readFlags(root));
  writeWords(set, draft.key, draft.words);
  print(howToUse(draft));
  return 0;
}
