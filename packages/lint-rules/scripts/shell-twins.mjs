import { readdirSync, readFileSync } from 'node:fs';
import { LIST, SHELLS, compareTwins, report, twinsOf } from '../src/shell-twins.mjs';

function filesUnder(shell) {
  return readdirSync(shell, { encoding: 'utf8', recursive: true }).map((file) => `${shell}${file}`);
}

const known = JSON.parse(readFileSync(LIST, 'utf8'));
const text = report(compareTwins(known, twinsOf(SHELLS.flatMap((shell) => filesUnder(shell)))));
if (text) {
  console.error(text);
}
process.exit(text ? 1 : 0);
