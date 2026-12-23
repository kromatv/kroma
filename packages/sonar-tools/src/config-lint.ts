// Guards sonar-project.properties against the one failure mode it cannot report
// itself: a pattern that matches nothing is not an error to Sonar, it simply
// stops applying. An exclusion silently lapses when its file is renamed, and the
// code it was meant to keep out of the denominator reappears there; a
// suppression silently lapses and the issue comes back as if never reviewed.
// Both have happened in this repo, which is why the properties file says so
// twice. Run: `bun run sonar:lint`.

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
