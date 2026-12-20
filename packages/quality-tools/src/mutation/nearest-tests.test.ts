import { describe, expect, it } from 'vitest';
import { importersAbove, type ModuleGraph, nearestTests } from './nearest-tests';

const graphOf = (imports: Record<string, string[]>, tests: string[]): ModuleGraph => ({
  importersOf: (file) => imports[file] ?? [],
  isTest: (file) => tests.includes(file),
});

describe('importersAbove', () => {
  it('walks the importers up, nearest first, each once, through a cycle', () => {
    const graph = graphOf(
      {
        'a.ts': ['b.ts', 'a.test.ts'],
        'b.ts': ['c.ts', 'a.ts'],
        'c.ts': ['c.test.ts', 'b.ts'],
      },
      [],
    );

    expect(importersAbove(graph, 'a.ts')).toEqual(['b.ts', 'a.test.ts', 'c.ts', 'c.test.ts']);
  });

  it('finds nothing above a module no one imports', () => {
    expect(importersAbove(graphOf({}, []), 'lonely.ts')).toEqual([]);
  });
});

describe('nearestTests', () => {
  it('keeps the test files only, the closest one first', () => {
    const graph = graphOf(
      { 'a.ts': ['b.ts'], 'b.ts': ['far.test.ts', 'c.ts'], 'c.ts': ['farther.test.ts'] },
      ['far.test.ts', 'farther.test.ts'],
    );

    expect(nearestTests(graph, 'a.ts')).toEqual(['far.test.ts', 'farther.test.ts']);
  });
});
