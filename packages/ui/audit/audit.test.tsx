import { describe, expect, it } from 'vitest';
import { scanKit } from './fanout-scan';
import { measureKit } from './views';

const KIT = measureKit();

describe('every story in the kit', () => {
  it('still renders', () => {
    const broken = KIT.filter((view) => view.error).map(
      (view) => `${view.id}/${view.view}: ${view.error}`,
    );

    expect(broken).toEqual([]);
  });

  it('gives a screen reader something to work with', () => {
    const findings = KIT.flatMap((view) =>
      view.access.findings.map(
        (finding) => `${view.id}/${view.view}: ${finding.kind} ${finding.note}`,
      ),
    );

    expect(findings).toEqual([]);
  });
});

describe('the kit', () => {
  it('allocates nothing inside a list render', async () => {
    const allocations = (await scanKit(process.cwd())).map(
      (alloc) => `${alloc.file}:${alloc.line} ${alloc.prop}`,
    );

    expect(allocations).toEqual([]);
  }, 120_000);
});
