import { parseArgs } from 'node:util';
import { labelKey } from '@kromatv/i18n/model';
import { addLocale } from './add-locale.ts';
import { checkWorkspace } from './check.ts';
import { type Context, known, primary } from './context.ts';
import { move, prune } from './edit.ts';
import { asJson, detail, type Names, overview, overviewMarkdown } from './report.ts';
import { type CatalogSet, keepsPolicy, localesOf, readFiles } from './set.ts';
import { inspectWorkspace } from './status.ts';
import { syncQuietly } from './sync-command.ts';
import { writeTypes } from './types.ts';

const SHOWN_KEYS = 30;

function endonyms(sets: readonly CatalogSet[]): Names {
  const app = primary(sets);
  return (locale) => {
    const key = labelKey(locale);
    for (const catalog of readFiles(app, locale).values()) {
      if (catalog[key]) {
        return catalog[key];
      }
    }
    return '';
  };
}

export function status(context: Context, args: string[]): number {
  const { sets, print } = context;
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      json: { type: 'boolean' },
      md: { type: 'boolean' },
      all: { type: 'boolean' },
    },
  });
  const languages = inspectWorkspace(sets);
  const [locale] = positionals;
  const picked =
    locale === undefined
      ? languages
      : languages.filter((language) => language.locale === known(context, locale));
  if (values.json) {
    print(JSON.stringify(asJson(picked), null, 2));
  } else if (values.md) {
    print(overviewMarkdown(picked, endonyms(sets)));
  } else if (locale === undefined) {
    print(overview(picked, endonyms(sets)));
  } else {
    const limit = values.all ? Number.POSITIVE_INFINITY : SHOWN_KEYS;
    for (const language of picked) {
      print(detail(language, endonyms(sets), limit));
    }
  }
  return 0;
}

export function check(context: Context, _args: string[]): number {
  const { sets, print } = context;
  const problems = checkWorkspace(sets, context.bin);
  for (const problem of problems) {
    print(`${problem.set}  ${problem.where}: ${problem.message}`);
  }
  if (problems.length === 0) {
    print('The catalogs hold.');
  }
  return problems.length === 0 ? 0 : 1;
}

export function types(context: Context, _args: string[]): number {
  const { sets, print } = context;
  const moved = writeTypes(sets);
  for (const path of moved) {
    print(`wrote ${path}`);
  }
  if (moved.length === 0) {
    print('The key types are current.');
  }
  return 0;
}

export function add(context: Context, args: string[]): number {
  const { sets, print } = context;
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { name: { type: 'string' } },
  });
  const [locale] = positionals;
  if (locale === undefined) {
    throw new Error('name the locale to add, like de or pt-BR');
  }
  const app = primary(sets);
  const added = addLocale(app, locale, values.name);
  syncQuietly(context);
  const { bin } = context;
  const where =
    app.layout === 'flat' ? `${app.dir}/${added.locale}.json` : `${app.dir}/${added.locale}`;
  print(`${added.locale}  ${added.name}`.trimEnd() + `: started in ${where}`);
  print(`Translate it:  ${bin} todo ${added.locale} --out ${added.locale}.todo.json`);
  if (keepsPolicy(app)) {
    print('Ship it:       set its stage to "beta" in i18n.json');
  }
  return 0;
}

export function pruneCommand(context: Context, args: string[]): number {
  const { sets, print } = context;
  const { positionals } = parseArgs({ args, allowPositionals: true });
  const [only] = positionals;
  let total = 0;
  for (const set of sets) {
    for (const locale of localesOf(set)) {
      if (locale === set.project.source || (only !== undefined && locale !== only)) {
        continue;
      }
      const removed = prune(set, locale);
      for (const key of removed) {
        print(`${set.name}  ${locale}: removed ${key}`);
      }
      total += removed.length;
    }
  }
  syncQuietly(context);
  if (total === 0) {
    print('Nothing to prune.');
  }
  return 0;
}

export function moveCommand(context: Context, args: string[]): number {
  const { sets, print } = context;
  const { positionals } = parseArgs({ args, allowPositionals: true });
  const [prefix, file] = positionals;
  if (prefix === undefined || file === undefined) {
    throw new Error(
      `usage: ${context.bin} mv <key-prefix> <file>, like: mv admin.backup admin/backup`,
    );
  }
  const app = primary(sets);
  const moved = move(app, prefix, file.replace(/\.json$/, ''));
  print(
    moved.length === 0
      ? `No message starts with ${prefix}, or they are in ${file} already.`
      : `Moved to ${file} in every language: ${moved.length} of them.`,
  );
  return 0;
}
