import { writeFileSync } from 'node:fs';

interface Reports<Result> {
  costReport: (result: Result) => string;
  changeReport: (before: Result, after: Result) => string;
}

interface Asked {
  out?: string;
  save?: string;
}

function keep(path: string | undefined, content: string): void {
  if (path) {
    writeFileSync(path, content);
  }
}

function reportOn<Result>([first, second]: readonly Result[], reports: Reports<Result>): string {
  if (!first) {
    return '';
  }
  return second ? reports.changeReport(first, second) : reports.costReport(first);
}

/** The report on one result, or on what changed from the first to the second.
 *  Writes it to `out`, and the last result to `save`. */
export function publish<Result>(
  results: readonly Result[],
  reports: Reports<Result>,
  { out, save }: Asked,
): string {
  const report = reportOn(results, reports);
  keep(out, report);
  keep(save, JSON.stringify(results.at(-1)));
  return report;
}
