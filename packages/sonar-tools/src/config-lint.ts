// A pattern that matches nothing is no error to Sonar: an exclusion lapses when its file is
// renamed. Run `bun run sonar:lint`.

import { readFileSync, realpathSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { configProblems } from './config-problems';
import { sourceFiles } from './source-files';

function underCwd(path: string): string {
  const full = realpathSync(path);
  const root = realpathSync(process.cwd());
  if (full !== root && !full.startsWith(root + sep)) {
    console.error(`${path} is outside ${root}.`);
    process.exit(1);
  }
  return full;
}

const config = underCwd(process.argv[2] ?? 'sonar-project.properties');
const name = relative(process.cwd(), config);
const problems = configProblems(readFileSync(config, 'utf8'), sourceFiles('.'));

if (problems.length > 0) {
  console.log(`${name}\n`);
  for (const problem of problems) {
    console.log(`  ${problem}`);
  }
  console.log(`\n${problems.length} problem(s).`);
  process.exit(1);
}
console.log(`${name}: every exclusion and suppression still matches something.`);
