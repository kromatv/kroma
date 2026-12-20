import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { changedFiles, mergeBase } from './git-changes';
import { type Layout, layout } from './layout';
import { type MergedCoverage, mergeCoverage } from './merged-coverage';
import {
  anyInTurn,
  changedLines,
  checkSurvivors,
  type CoverageFlag,
  coverageFlag,
  type MutationRun,
  mutationRuns,
  mutatorArguments,
  runsOver,
  survivedBy,
} from './mutate';
import { root } from './root';
import { type MutationScope, parseMutationScope } from './scope';
import { isTestSupport, sourceFiles } from './sources';
import { streamTool } from './tool';
import { trackedFiles } from './tracked-files';

interface Session {
  at: Layout;
  coverage: MergedCoverage;
  extra: string[];
}

interface Target {
  runs: MutationRun[];
  extra: string[];
}

const COVERAGE_NOTE: Record<CoverageFlag, string> = {
  '--use-existing-coverage': 'mutating the lines the coverage report hits',
  '--no-coverage': 'no coverage report holds these files, so every site is run',
};

async function mutate(run: MutationRun, session: Session): Promise<boolean> {
  const coverage = coverageFlag(run, session.coverage.measured);
  console.log(`${run.language}: ${COVERAGE_NOTE[coverage]}`);
  const args = mutatorArguments(run, coverage, session.extra);
  return survivedBy(await streamTool(session.at, 'fast_mutate', args), run);
}

async function changedTarget(at: Layout, scope: MutationScope): Promise<Target> {
  const changes = (await changedFiles(at.root, await mergeBase(at.root, scope.base))).filter(
    (change) => sourceFiles([change.file]).length > 0 && !isTestSupport(change.file),
  );
  const table = join(at.root, 'target/mutation/changed-lines.json');
  mkdirSync(dirname(table), { recursive: true });
  writeFileSync(table, JSON.stringify(changedLines(changes)));
  return { runs: runsOver(changes.map((change) => change.file)), extra: ['--lines-of', table] };
}

async function target(at: Layout, scope: MutationScope): Promise<Target> {
  if (scope.changed) {
    return changedTarget(at, scope);
  }
  return { runs: mutationRuns(scope.paths, await trackedFiles(at.root)), extra: [] };
}

export async function main(argv: string[]): Promise<void> {
  const scope = parseMutationScope(argv);
  const at = layout(root);
  const { runs, extra } = await target(at, scope);
  const session = { at, coverage: mergeCoverage(at, []), extra: [...extra, ...scope.extra] };
  const survived = await anyInTurn(runs, (run) => mutate(run, session));
  checkSurvivors({ changed: scope.changed, survived });
}
