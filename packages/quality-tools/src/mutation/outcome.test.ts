import { describe, expect, it } from 'vitest';
import { failedModules, failures, packageOf } from './outcome';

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
