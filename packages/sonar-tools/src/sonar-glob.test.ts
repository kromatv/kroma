import { describe, expect, it } from 'vitest';
import { sonarGlob } from './sonar-glob';

describe('sonarGlob', () => {
  it.each([
    ['**/*.ts', 'a.ts'],
    ['**/*.ts', 'a/b/c.ts'],
    ['packages/**', 'packages/ui/src/a.ts'],
    ['packages/*/src/**/*.ts', 'packages/ui/src/a.ts'],
    ['a?.ts', 'ab.ts'],
    ['a+(b).ts', 'a+(b).ts'],
  ])('%s matches %s', (glob, path) => {
    expect(sonarGlob(glob).test(path)).toBe(true);
  });

  it.each([
    ['*.ts', 'a/b.ts'],
    ['packages/*/a.ts', 'packages/ui/src/a.ts'],
    ['a?.ts', 'a/.ts'],
    ['a.ts', 'axts'],
    ['a.ts', 'a.tsx'],
    ['a.ts', 'b/a.ts'],
  ])('%s does not match %s', (glob, path) => {
    expect(sonarGlob(glob).test(path)).toBe(false);
  });
});
