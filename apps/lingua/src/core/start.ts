import { labelKey, type Project, stageOf } from '@kromatv/i18n/model';
import { languageName } from '@kromatv/i18n-tools/language-name';
import { folderFileOf, inserted, type Source, sourceOf } from '@kromatv/i18n-tools/source';
import { pathOf } from './config';
import { fill } from './fill';
import { policyLocales, withDraftLocale } from './policy';
import { localeFiles, localesOn, projectFile, type Shelf, writeCatalog } from './shelf';

function readSource(shelf: Shelf, policy: Project): Source {
  return sourceOf(policy.source, localeFiles(shelf, policy.source));
}

function startEmpty(shelf: Shelf, source: Source, locale: string): void {
  const [file] = source.files.keys();
  if (file !== undefined) {
    writeCatalog(shelf, { locale, file, source: source.locale }, {});
  }
}

interface Naming {
  shelf: Shelf;
  policy: Project;
  locale: string;
  key: string;
  file: string;
  endonym: string;
}

function namingOf(shelf: Shelf, policy: Project, locale: string): Naming {
  const key = labelKey(locale);
  const file = folderFileOf(readSource(shelf, policy), key);
  return { shelf, policy, locale, key, file, endonym: languageName(locale, locale) ?? locale };
}

const names = ({ shelf, key, file }: Naming, other: string): boolean =>
  localeFiles(shelf, other).get(file)?.[key] !== undefined;

const nameIn = ({ locale, endonym }: Naming, other: string): string =>
  languageName(locale, other) ?? endonym;

function nameInSource(naming: Naming): void {
  const { shelf, policy, key, file } = naming;
  const source = readSource(shelf, policy);
  if (!names(naming, source.locale)) {
    const named = inserted(source.files.get(file) ?? {}, key, nameIn(naming, source.locale));
    writeCatalog(shelf, { locale: source.locale, file, source: source.locale }, named);
  }
}

function nameInStable(naming: Naming): void {
  const { shelf, policy, locale, key } = naming;
  const source = readSource(shelf, policy);
  const stable = localesOn(shelf).filter(
    (other) =>
      ![locale, source.locale].includes(other) &&
      !names(naming, other) &&
      stageOf(policy, other) === 'stable',
  );
  for (const other of stable) {
    fill(shelf, source, { locale: other, entries: { [key]: nameIn(naming, other) } });
  }
}

function nameEverywhere(shelf: Shelf, policy: Project, locale: string): void {
  const naming = namingOf(shelf, policy, locale);
  const { file, key, endonym } = naming;
  nameInSource(naming);
  writeCatalog(shelf, { locale, file, source: policy.source }, { [key]: endonym });
  nameInStable(naming);
}

/** Start `locale` as `i18n add` does and list it in `i18n.json` as a draft; false, writing nothing, when it exists. */
export function startLocale(shelf: Shelf, policy: Project, locale: string): boolean {
  const policyText = projectFile(shelf, 'policy');
  if (
    policyText === undefined ||
    [...localesOn(shelf), ...policyLocales(policy)].includes(locale)
  ) {
    return false;
  }
  const source = readSource(shelf, policy);
  if (source.catalog[labelKey(policy.source)] === undefined) {
    startEmpty(shelf, source, locale);
  } else {
    nameEverywhere(shelf, policy, locale);
  }
  const at = pathOf(shelf.root, { kind: 'policy', locale: '', file: '' });
  shelf.files.set(at, withDraftLocale(policyText, locale));
  return true;
}
