import type { ChangedFile, LineRange } from './changes';
import {
  cleanPath,
  isTestSupport,
  type Language,
  languageOf,
  sourceFiles,
  underPaths,
} from './sources';

export interface MutationRun {
  language: Language;
  files: string[];
  timeoutFactor: number;
}

export type CoverageFlag = '--use-existing-coverage' | '--no-coverage';

const LANGUAGES: readonly Language[] = ['typescript', 'rust'];

const TIMEOUT_FACTOR: Record<Language, number> = { typescript: 10, rust: 3 };

/**
 * One run per language among `files`. A mutant's timeout is the run's factor
 * times its file's warm baseline: the tests that reach a TypeScript file, or an
 * incremental build of a Rust crate with its tests.
 */
export function runsOver(files: readonly string[]): MutationRun[] {
  return LANGUAGES.map((language) => ({
    language,
    files: files.filter((file) => languageOf(file) === language),
    timeoutFactor: TIMEOUT_FACTOR[language],
  })).filter((run) => run.files.length > 0);
}

/** The runs over every measured source file under the given directories or files. */
export function mutationRuns(paths: readonly string[], tracked: readonly string[]): MutationRun[] {
  const runs = runsOver(underPaths(sourceFiles(tracked), paths));
  if (runs.length === 0) {
    throw new Error(`no measured source file under ${paths.map(cleanPath).join(', ')}`);
  }
  return runs;
}

/** The changes a mutation run takes: measured source files, never a test or its support. */
export function mutableChanges(changes: readonly ChangedFile[]): ChangedFile[] {
  return changes.filter(
    (change) => sourceFiles([change.file]).length > 0 && !isTestSupport(change.file),
  );
}

const linesOf = (range: LineRange) =>
  Array.from({ length: range.end - range.start + 1 }, (_, offset) => range.start + offset);

/**
 * The lines a change adds or rewrites, per modified file. A file the change
 * adds is left out of the table, so all of it is mutated.
 */
export function changedLines(changes: readonly ChangedFile[]): Record<string, number[]> {
  return Object.fromEntries(
    changes
      .filter((change) => !change.added)
      .map((change) => [change.file, change.lines.flatMap(linesOf)]),
  );
}

/** mutator's argument list for one run. `extra` comes last among the options, so a caller's flag wins. */
export function mutatorArguments(
  run: MutationRun,
  coverage: CoverageFlag,
  extra: readonly string[],
): string[] {
  return [coverage, '--timeout-factor', String(run.timeoutFactor), ...extra, ...run.files];
}

const SURVIVORS = 3;

/** Whether a run left mutants alive, from mutator's exit code; any other failure throws. */
export function survivedBy(code: number, run: Pick<MutationRun, 'language'>): boolean {
  if (code !== 0 && code !== SURVIVORS) {
    throw new Error(`mutator exited ${code} on ${run.language}`);
  }
  return code === SURVIVORS;
}

/** The coverage flag for a run: the existing report when it holds one of the run's files. */
export function coverageFlag(run: MutationRun, measured: (file: string) => boolean): CoverageFlag {
  return run.files.some(measured) ? '--use-existing-coverage' : '--no-coverage';
}

/** Runs `each` over `items` one after the other, and tells whether any returned true. */
export function anyInTurn<T>(
  items: readonly T[],
  each: (item: T) => Promise<boolean>,
): Promise<boolean> {
  return items.reduce<Promise<boolean>>(async (before, item) => {
    const earlier = await before;
    return (await each(item)) || earlier;
  }, Promise.resolve(false));
}

/** Fails a `--changed` run that left a mutant alive; a run over whole paths only reports. */
export function checkSurvivors({
  changed,
  survived,
}: {
  changed: boolean;
  survived: boolean;
}): void {
  if (changed && survived) {
    throw new Error('a mutant of a changed line survived: the table above names it');
  }
}
