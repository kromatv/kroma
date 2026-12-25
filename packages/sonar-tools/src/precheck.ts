// The rules one line can decide, before a push: `bun run sonar:precheck`. Cognitive complexity
// (S3776) and nested ternaries (S3358) are left to CI.

import { existsSync, readFileSync } from 'node:fs';
import { isScanned, likelyIssues } from './sonar-patterns';

// The changed files, from stdin: Sonar gates a pull request on its new code, and flags a shell
// call to `git`.
const files = readFileSync(0, 'utf8')
  .split('\n')
  .filter((file) => isScanned(file) && existsSync(file));

const issues = files.flatMap((file) => likelyIssues(file, readFileSync(file, 'utf8')));
for (const issue of issues) {
  console.log(issue);
}

console.log(
  issues.length
    ? `\n${issues.length} likely Sonar issue(s) in ${files.length} changed file(s).`
    : `No known Sonar patterns in ${files.length} changed file(s).`,
);
process.exit(issues.length ? 1 : 0);
