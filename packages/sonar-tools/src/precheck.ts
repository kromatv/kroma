// A fast, offline stand-in for the SonarCloud rules this repo keeps tripping.
// The real analysis runs in CI and takes ~10 minutes; this covers the
// mechanical, single-line patterns a regex can decide with no false
// positives, so a regression is caught before the push. NOT a replacement for
// the CI scan: cognitive complexity (S3776) and nested ternaries (S3358) are
// left out, since neither can be decided from one line without false
// positives. Run: `bun run sonar:precheck`.

import { existsSync, readFileSync } from 'node:fs';
import { isScanned, likelyIssues } from './sonar-patterns';

// Read from stdin rather than derived, so this spawns nothing: shelling out
// to `git` was itself two Sonar findings. The caller passes CHANGED files
// because Sonar gates a PR on its new code; every pattern still standing on
// `main` is one it has already accepted.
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
