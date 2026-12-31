import { z } from 'zod';

const SEVERITIES = ['critical', 'high', 'moderate', 'low'] as const;
type Severity = (typeof SEVERITIES)[number];

const Advisory = z.object({
  id: z.number().int(),
  url: z.url(),
  title: z.string().nonempty(),
  severity: z.enum(SEVERITIES),
  vulnerable_versions: z.string(),
  cwe: z.array(z.string()).default([]),
});
type Advisory = z.infer<typeof Advisory>;

/** `bun audit --json`: the advisories against the packages in `bun.lock`, by package name. */
export const BunAudit = z.record(z.string(), z.array(Advisory));
export type BunAudit = z.infer<typeof BunAudit>;

const LEVEL: Record<Severity, string> = {
  critical: 'error',
  high: 'error',
  moderate: 'warning',
  low: 'note',
};

const SECURITY_SEVERITY: Record<Severity, string> = {
  critical: '9.0',
  high: '7.0',
  moderate: '4.0',
  low: '0.1',
};

const ruleId = (advisory: Advisory) => advisory.url.split('/').at(-1) ?? String(advisory.id);

const rule = (advisory: Advisory) => ({
  id: ruleId(advisory),
  shortDescription: { text: advisory.title },
  helpUri: advisory.url,
  properties: {
    tags: ['security', ...advisory.cwe],
    'security-severity': SECURITY_SEVERITY[advisory.severity],
  },
});

const result = (name: string, advisory: Advisory, startLine: number) => ({
  ruleId: ruleId(advisory),
  level: LEVEL[advisory.severity],
  message: { text: `${name} ${advisory.vulnerable_versions}: ${advisory.title}` },
  locations: [
    { physicalLocation: { artifactLocation: { uri: 'bun.lock' }, region: { startLine } } },
  ],
});

/**
 * The 1-based line of a text `bun.lock` that installs the first copy of the package `affected`
 * accepts. Its first copy when it accepts none, 1 when the lockfile names none.
 */
export function lockLine(
  lock: string,
  name: string,
  affected: (version: string) => boolean,
): number {
  const copies = lock.split('\n').flatMap((text, index) => {
    const version = text.split(`": ["${name}@`)[1]?.split('"')[0];
    return version === undefined ? [] : [{ version, line: index + 1 }];
  });
  const atFault = copies.filter(({ version }) => affected(version));
  const [{ line } = { line: 1 }] = [...atFault, ...copies];
  return line;
}

/**
 * The audit as one SARIF run for code scanning, each finding placed on the
 * entry in `bun.lock` of the copy at fault, so an alert keeps its place between runs.
 */
export function auditSarif(
  audit: BunAudit,
  lock: string,
  satisfies: (version: string, range: string) => boolean,
) {
  const found = Object.entries(audit).flatMap(([name, advisories]) =>
    advisories.map((advisory) => ({ name, advisory })),
  );
  const rules = new Map(found.map(({ advisory }) => [ruleId(advisory), rule(advisory)]));
  const results = found.map(({ name, advisory }) => {
    const affected = (version: string) => satisfies(version, advisory.vulnerable_versions);
    return result(name, advisory, lockLine(lock, name, affected));
  });
  return {
    version: '2.1.0',
    runs: [{ tool: { driver: { name: 'bun audit', rules: [...rules.values()] } }, results }],
  };
}

/** The run page's table: advisories by severity, and how many packages carry them. */
export function auditSummary(audit: BunAudit): string {
  const advisories = Object.values(audit).flat();
  const rows = SEVERITIES.map((severity) => {
    const count = advisories.filter((advisory) => advisory.severity === severity).length;
    return `| ${severity} | ${count} |`;
  });
  return [
    '### Dependency advisories',
    '',
    `${advisories.length} advisories in ${Object.keys(audit).length} packages (bun audit).`,
    '',
    '| severity | advisories |',
    '|---|---|',
    ...rows,
  ].join('\n');
}
