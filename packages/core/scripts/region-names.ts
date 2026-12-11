import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  cldrRelease,
  interfaceLanguages,
  joinedNames,
  type Policy,
  regionCodes,
  sidecar,
  subdivisionCodes,
  subdivisionFiles,
  tableSource,
} from './region-table.ts';

const CORE = join(import.meta.dirname, '..');
const OUT = join(CORE, 'src', 'region-names');
const POLICY = join(CORE, 'src', 'locales', 'i18n.json');
const AGES = join(CORE, '../../server/crates/kroma-domain/src/ratings/ages.tsv');
const CLDR = String(process.versions.cldr);

function cldrFile(path: string): Promise<string | null> {
  const url = `https://raw.githubusercontent.com/unicode-org/cldr/${cldrRelease(process.versions.cldr)}/${path}`;
  return fetch(url).then((answer) => (answer.ok ? answer.text() : null));
}

async function subdivisionXml(language: string): Promise<string> {
  const found = await Promise.all(subdivisionFiles(language).map(cldrFile));
  return found.find((xml) => xml !== null) ?? '';
}

async function namesIn(language: string, codes: string[], subdivisions: string[]): Promise<string> {
  const [own, english] = await Promise.all([subdivisionXml(language), subdivisionXml('en')]);
  return joinedNames(language, { codes, subdivisions, own, english });
}

async function main(): Promise<void> {
  const subdivisions = subdivisionCodes(readFileSync(AGES, 'utf8'));
  const codes = regionCodes();
  const policy: Policy = JSON.parse(readFileSync(POLICY, 'utf8'));
  const names = await Promise.all(
    interfaceLanguages(policy).map(async (language): Promise<[string, string]> => [
      language,
      await namesIn(language, codes, subdivisions),
    ]),
  );
  const license = await cldrFile('LICENSE');
  if (!license) {
    throw new Error(`no LICENSE in CLDR ${CLDR}`);
  }
  const origin = `CLDR ${CLDR} (Node ${process.version}, ICU ${process.versions.icu})`;
  writeFileSync(
    join(OUT, 'region-names.gen.ts'),
    tableSource([...codes, ...subdivisions], names, origin),
  );
  writeFileSync(join(OUT, 'third-party.json'), sidecar(CLDR));
  writeFileSync(join(OUT, 'Unicode-cldr.txt'), license);
}

await main();
