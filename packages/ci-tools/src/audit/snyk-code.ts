import { z } from 'zod';

const Result = z.looseObject({
  ruleId: z.string(),
  level: z.enum(['error', 'warning', 'note', 'none']).default('warning'),
});

/** The SARIF `snyk code test` writes: what is read here, and the rest as it came. */
export const SnykCodeSarif = z.looseObject({
  runs: z.array(z.looseObject({ results: z.array(Result) })),
});
export type SnykCodeSarif = z.infer<typeof SnykCodeSarif>;

const SEVERITY = { error: 'high', warning: 'medium', note: 'low' } as const;

/** The run page's table for Snyk Code, whose SARIF levels stand for its three severities. */
export function codeSummary(log: SnykCodeSarif): string {
  const results = log.runs.flatMap((run) => run.results);
  const rows = Object.entries(SEVERITY).map(([level, severity]) => {
    const count = results.filter((result) => result.level === level).length;
    return `| ${severity} | ${count} |`;
  });
  return ['### Snyk Code', '', '| severity | findings |', '|---|---|', ...rows].join('\n');
}

/** `log` without the findings in test code, which Snyk marks at the end of the rule's id. */
export const withoutTests = (log: SnykCodeSarif): SnykCodeSarif => ({
  ...log,
  runs: log.runs.map((run) => ({
    ...run,
    results: run.results.filter(({ ruleId }) => !ruleId.endsWith('/test')),
  })),
});
