import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { overridesOf, sorted } from './debt.mjs';

const DEBT = 'packages/lint-rules/debt';
const COUNTS = 'counts.json';
const ROOT = 'root';

/** The folder a file's debt is kept in: its package, or `root` for a file of no package. */
export function areaOf(file) {
  const [group, name, ...inside] = file.split('/');
  return inside.length > 0 ? `${group}/${name}` : ROOT;
}

/** The counts of each folder, `{ area: { rule: { file: count } } }`. */
export function splitByArea(counts) {
  const areas = {};
  for (const [rule, files] of Object.entries(counts)) {
    for (const [file, count] of Object.entries(files)) {
      const area = (areas[areaOf(file)] ??= {});
      area[rule] ??= {};
      area[rule][file] = count;
    }
  }
  return areas;
}

function areasOnDisk(folder) {
  return existsSync(folder)
    ? readdirSync(folder, { encoding: 'utf8', recursive: true })
        .filter((path) => path.endsWith(COUNTS))
        .map((path) => dirname(path).replaceAll('\\', '/'))
    : [];
}

/** The recorded debt of the repository, read from the folder of every package. */
export function readDebt(root) {
  const folder = join(root, DEBT);
  const counts = {};
  for (const area of areasOnDisk(folder)) {
    const recorded = JSON.parse(readFileSync(join(folder, area, COUNTS), 'utf8'));
    for (const [rule, files] of Object.entries(recorded)) {
      counts[rule] = { ...counts[rule], ...files };
    }
  }
  return sorted(counts);
}

function write(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

/** Records `counts` and the overrides made from them, a folder per package. A
 * package that owes nothing any more keeps its two files, empty: the config
 * extends them by name. */
export function writeDebt(root, counts) {
  const folder = join(root, DEBT);
  const areas = splitByArea(sorted(counts));
  for (const area of new Set([...areasOnDisk(folder), ...Object.keys(areas)])) {
    const owed = areas[area] ?? {};
    mkdirSync(join(folder, area), { recursive: true });
    write(join(folder, area, COUNTS), owed);
    write(join(folder, area, 'oxlintrc.json'), { overrides: overridesOf(owed) });
  }
}

/** What `.oxlintrc.json` has to extend for the recorded debt to stay quiet. */
export function extendsOf(root) {
  return areasOnDisk(join(root, DEBT))
    .sort((one, other) => (one < other ? -1 : 1))
    .map((area) => `./${DEBT}/${area}/oxlintrc.json`);
}
