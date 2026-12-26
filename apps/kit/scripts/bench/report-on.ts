interface Reports<Result> {
  costReport: (result: Result) => string;
  changeReport: (before: Result, after: Result) => string;
}

/** The report on one result, or on what changed from the first to the second. */
export function reportOn<Result>(
  results: readonly Result[],
  { costReport, changeReport }: Reports<Result>,
): string {
  const [first, second] = results;
  return first && second ? changeReport(first, second) : results.map(costReport).join('');
}
