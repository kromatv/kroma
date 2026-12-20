import { describe, expect, it } from 'vitest';
import { failedModules, failures, packageOf, passingSeconds, secondsFor } from './outcome';

describe('packageOf', () => {
  const manifests = new Set(['/repo/packages/core/package.json', '/repo/package.json']);
  const exists = (path: string) => manifests.has(path);

  it('climbs to the nearest directory holding a package.json', () => {
    expect(packageOf('/repo', '/repo/packages/core/src/hevc/engine.ts', exists)).toBe(
      '/repo/packages/core',
    );
  });

  it('stops at the root when no package.json sits below it', () => {
    expect(packageOf('/repo', '/repo/scripts/tool.ts', exists)).toBe('/repo');
  });

  it('never climbs above the root', () => {
    expect(packageOf('/repo', '/elsewhere/file.ts', exists)).toBe('/repo');
  });
});

const passed = (moduleId: string) => ({ moduleId, ok: () => true });

const failed = (moduleId: string) => ({ moduleId, ok: () => false });

describe('failures', () => {
  it('names the failed modules of this run only, once each', () => {
    const result = {
      testModules: [
        failed('a.test.ts'),
        failed('a.test.ts'),
        failed('old.test.ts'),
        passed('b.test.ts'),
      ],
      unhandledErrors: [],
    };

    expect(failures(result, [{ moduleId: 'a.test.ts' }, { moduleId: 'b.test.ts' }])).toBe(
      'a.test.ts',
    );
  });

  it('is empty when every module of the run passed', () => {
    const result = { testModules: [passed('a.test.ts')], unhandledErrors: [] };

    expect(failures(result, [{ moduleId: 'a.test.ts' }])).toBe('');
  });

  it('counts an unhandled error as a failure', () => {
    const result = { testModules: [], unhandledErrors: [new Error('late')] };

    expect(failures(result, [])).toBe('an unhandled error');
  });
});

describe('failedModules', () => {
  it('lists the failed modules of this run once each, and nothing for an unhandled error', () => {
    const result = {
      testModules: [failed('a.test.ts'), failed('a.test.ts'), failed('old.test.ts')],
      unhandledErrors: [new Error('late')],
    };

    expect(failedModules(result, [{ moduleId: 'a.test.ts' }])).toEqual(['a.test.ts']);
  });
});

const timed = (moduleId: string, state: 'passed' | 'failed') => ({
  moduleId,
  ok: () => state === 'passed',
  diagnostic: () => ({
    environmentSetupDuration: 100,
    prepareDuration: 200,
    collectDuration: 300,
    setupDuration: 400,
    duration: 1000,
  }),
});

describe('passingSeconds', () => {
  it('times each passing module of this run, setup and imports included', () => {
    const result = {
      testModules: [
        timed('a.test.ts', 'passed'),
        timed('b.test.ts', 'failed'),
        timed('old.test.ts', 'passed'),
      ],
      unhandledErrors: [],
    };

    const times = passingSeconds(result, [{ moduleId: 'a.test.ts' }, { moduleId: 'b.test.ts' }]);

    expect(times).toEqual(new Map([['a.test.ts', 2]]));
  });

  it('times nothing in a run that ended with an unhandled error', () => {
    const result = {
      testModules: [timed('a.test.ts', 'passed')],
      unhandledErrors: [new Error('late')],
    };

    expect(passingSeconds(result, [{ moduleId: 'a.test.ts' }]).size).toBe(0);
  });
});

describe('secondsFor', () => {
  const times = new Map([
    ['a.test.ts', 1.5],
    ['b.test.ts', 2],
  ]);

  it('adds up the times of the tests', () => {
    expect(secondsFor(times, ['a.test.ts', 'b.test.ts'])).toBe(3.5);
  });

  it('is zero for no tests', () => {
    expect(secondsFor(times, [])).toBe(0);
  });

  it('is undefined when one test has no time', () => {
    expect(secondsFor(times, ['a.test.ts', 'c.test.ts'])).toBeUndefined();
  });
});
