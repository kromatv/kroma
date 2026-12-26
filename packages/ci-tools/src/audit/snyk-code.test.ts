import { describe, expect, it } from 'vitest';
import { codeSummary, SnykCodeSarif, withoutTests } from './snyk-code';

describe('codeSummary', () => {
  it('reads the SARIF levels as Snyk Code severities, a missing level as a warning', () => {
    const log = SnykCodeSarif.parse({
      runs: [
        {
          tool: { driver: { name: 'SnykCode' } },
          results: [
            { ruleId: 'javascript/reDOS', level: 'error' },
            { ruleId: 'javascript/OR' },
            { ruleId: 'javascript/PT', level: 'note' },
            { ruleId: 'javascript/PT', level: 'note' },
          ],
        },
      ],
    });

    const table = codeSummary(log);

    expect(table).toContain('| high | 1 |');
    expect(table).toContain('| medium | 1 |');
    expect(table).toContain('| low | 2 |');
  });
});

describe('withoutTests', () => {
  it('drops what Snyk marks as test code and leaves the rest of the file as it was', () => {
    const tool = { driver: { name: 'SnykCode', rules: [{ id: 'javascript/OR' }] } };
    const kept = {
      ruleId: 'javascript/OR',
      ruleIndex: 0,
      level: 'warning',
      fingerprints: { 0: 'a' },
    };
    const dropped = {
      ruleId: 'javascript/HardcodedNonCryptoSecret/test',
      ruleIndex: 1,
      level: 'note',
    };
    const log = SnykCodeSarif.parse({
      version: '2.1.0',
      runs: [{ tool, results: [dropped, kept] }],
    });

    const sent = withoutTests(log);

    expect(sent).toEqual({ version: '2.1.0', runs: [{ tool, results: [kept] }] });
  });
});
