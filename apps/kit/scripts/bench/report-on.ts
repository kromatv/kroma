interface Reports<Result> {
  costReport: (result: Result) => string;
  changeReport: (before: Result, after: Result) => string;
}

/** The report on one result, or on what changed from the first to the second. */
export function reportOn<Result>(
  [first, second]: readonly Result[],
  { costReport, changeReport }: Reports<Result>,
): string {
  if (!first) {
    return '';
  }
  return second ? changeReport(first, second) : costReport(first);
}
