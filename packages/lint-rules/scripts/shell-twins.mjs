import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIST, SHELLS, compareTwins, report, twinsOf } from '../src/shell-twins.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const root = process.env.KROMA_LINT_ROOT ?? repo;

function filesUnder(shell) {
  return readdirSync(join(root, shell), { encoding: 'utf8', recursive: true }).map(
    (file) => `${shell}${file}`,
  );
}

const known = JSON.parse(readFileSync(join(root, LIST), 'utf8'));
const text = report(compareTwins(known, twinsOf(SHELLS.flatMap((shell) => filesUnder(shell)))));
if (text) {
  console.error(text);
}
process.exit(text ? 1 : 0);
