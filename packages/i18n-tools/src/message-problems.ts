import {
  generalForm,
  type Message,
  namespaceOf,
  namespaceOfFile,
  pluralCategories,
  tokensIn,
  variablesOf,
  variantOf,
} from '@kromatv/i18n/model';
import { type CatalogSet, catalogName, readFiles } from './set.ts';
import type { Source } from './source.ts';
import { fileOf, type LocaleStatus } from './status.ts';

/** Something the check refuses, and where. */
export interface Problem {
  readonly set: string;
  readonly where: string;
  readonly message: string;
}

/** One set under check, and how the command that fixes a problem is spelled. */
export interface Checked {
  readonly set: CatalogSet;
  readonly source: Source;
  readonly bin: string;
}

const REF = /\$t\(\s*([\w.-]+)\s*\)/g;

function misplaced({ set, source, bin }: Checked, file: string, key: string): string | null {
  if (set.layout === 'flat') {
    return null;
  }
  if (namespaceOf(key) !== namespaceOfFile(file)) {
    return `${key} is not a message of ${namespaceOfFile(file)}`;
  }
  const home = fileOf(set, source, key);
  if (home === file) {
    return null;
  }
  return `${key} belongs in ${home}.json, where ${source.locale} has it: run \`${bin} sync\``;
}

function quoteProblems({ set, source }: Checked, key: string, template: string): string[] {
  const problems: string[] = [];
  for (const [, quoted = ''] of template.matchAll(REF)) {
    if (source.catalog[quoted] === undefined) {
      problems.push(`${key} quotes ${quoted}, which is no message`);
    } else if (
      set.layout === 'folder' &&
      fileOf(set, source, quoted) !== fileOf(set, source, key)
    ) {
      problems.push(
        `${key} quotes ${quoted}: a message only quotes its own file, the one it loads with`,
      );
    }
  }
  return problems;
}

/** What a locale's files get wrong: a key twice, in the wrong file, empty, or quoting no message. */
export function fileProblems(checked: Checked, locale: string): Problem[] {
  const { set, source } = checked;
  const problems: Problem[] = [];
  const written = new Map<string, string>();
  for (const [file, catalog] of readFiles(set, locale)) {
    const where = catalogName(set, locale, file);
    const report = (message: string | null) => {
      if (message !== null) {
        problems.push({ set: set.name, where, message });
      }
    };
    for (const [key, template] of Object.entries(catalog)) {
      const twin = written.get(key);
      if (twin !== undefined) {
        report(`${key} is also in ${twin}.json`);
      }
      written.set(key, file);
      report(misplaced(checked, file, key));
      if (template === '' && locale !== source.locale) {
        report(`${key} is empty: leave an untranslated message out instead`);
      }
      for (const problem of quoteProblems(checked, key, template)) {
        report(problem);
      }
    }
  }
  return problems;
}

/** What a translation gets wrong beside its source: a stray, a lost form, a name never passed. */
export function translationProblems(checked: Checked, status: LocaleStatus): Problem[] {
  const { set, source, bin } = checked;
  const at = (key: string) => (message: string) => ({
    set: set.name,
    where: catalogName(set, status.locale, fileOf(set, source, key)),
    message,
  });
  const strays = status.strays.map((key) =>
    at(key)(`${key} is no message of ${source.locale}: run \`${bin} prune\``),
  );
  const wrong = [...status.messages].flatMap(([key, translation]) =>
    besideSource(source, key, translation).map(at(key)),
  );
  return [...strays, ...wrong];
}

function besideSource(source: Source, key: string, translation: Message): string[] {
  const original = source.messages.get(key);
  if (!original) {
    return [];
  }
  const forms = Object.keys(translation.forms).join(', ');
  const headless = generalForm(translation) === undefined;
  const known = variablesOf(original);
  const unpassed = Object.entries(translation.forms).flatMap(([form, template]) => {
    const unknown = tokensIn(template).filter((name) => !known.has(name));
    const names = `{${unknown.join('}, {')}}`;
    return unknown.length > 0
      ? [`${form} names ${names}, which ${source.locale} never passes`]
      : [];
  });
  return [...(headless ? [`${forms} has no ${key} beside it`] : []), ...unpassed];
}

/** The plural forms a language does not have. */
export function pluralProblems(
  { set, source }: Checked,
  locale: string,
  messages: ReadonlyMap<string, Message>,
): Problem[] {
  const categories = pluralCategories(locale);
  if (categories === null) {
    return [];
  }
  const allowed = new Set<string>(['zero', ...categories]);
  return [...messages.values()]
    .flatMap((message) => Object.keys(message.forms))
    .flatMap((form) => {
      const category = variantOf(form, source.bases)?.category;
      return category === undefined || allowed.has(category) ? [] : [{ form, category }];
    })
    .map(({ form, category }) => ({
      set: set.name,
      where: catalogName(set, locale, fileOf(set, source, form)),
      message: `${form}: ${category} is no plural category of ${locale} (${categories.join(', ')})`,
    }));
}
