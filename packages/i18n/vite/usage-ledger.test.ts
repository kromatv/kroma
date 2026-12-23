import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { keysNamedIn } from './scan.ts';
import { type BundledBuild, UsageLedger, type UsageLimits } from './usage-ledger.ts';

const KEYS = new Map([['nav', ['nav.home', 'nav.back']]]);
const PAGE = '/app/src/page.tsx';
const BUNDLE = {
  'entry.js': { type: 'chunk', isEntry: true, imports: [], moduleIds: [PAGE] },
};

const reportPath = () => join(mkdtempSync(join(tmpdir(), 'usage-')), 'usage.json');

function build(name: string): BundledBuild {
  const modules = new Map([
    [PAGE, { importers: ['/app/src/main.tsx'], isEntry: false }],
    ['/app/src/main.tsx', { importers: [], isEntry: true }],
  ]);
  return {
    environment: { name, config: { root: '/app' } },
    getModuleInfo: (id) => modules.get(id) ?? null,
  };
}

function closed(limits: UsageLimits, name = 'client'): string | null {
  const ledger = new UsageLedger(limits);
  ledger.note(PAGE, keysNamedIn("t('nav.home')", KEYS));
  return ledger.close(build(name), BUNDLE, KEYS);
}

describe('a build held to a number of messages', () => {
  it('fails past it, naming the file and the imports that led to it', () => {
    expect(closed({ boot: 1 })).toBe(
      [
        'Messages fetched before the first screen: 2. This build allows 1.',
        '  nav: 1 of 2 named, through src/main.tsx > src/page.tsx',
      ].join('\n'),
    );
  });

  it('passes at the limit', () => {
    expect(closed({ boot: 2 })).toBeNull();
  });

  it('is only held to it where a first screen exists', () => {
    expect(closed({ boot: 1 }, 'ssr')).toBeNull();
  });
});

describe('a build asked for a report', () => {
  it('keeps every environment it built in the one file', () => {
    const report = reportPath();
    const ledger = new UsageLedger({ report });

    ledger.close(build('client'), BUNDLE, KEYS);
    ledger.close(build('ssr'), {}, KEYS);

    expect(Object.keys(JSON.parse(readFileSync(report, 'utf8')))).toEqual(['client', 'ssr']);
  });

  it('is not failed when no limit was set', () => {
    const report = reportPath();

    expect(closed({ report })).toBeNull();
    expect(existsSync(report)).toBe(true);
  });
});

it('measures nothing when neither was asked for', () => {
  expect(closed({})).toBeNull();
});
