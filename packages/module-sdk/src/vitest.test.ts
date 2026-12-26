import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { hostRuntime, moduleTests } from './vitest';

function runtimeWith(...names: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-host-runtime-'));
  for (const name of names) {
    const file = join(dir, `${name}.js`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '');
  }
  return dir;
}

function resolved(dir: string, specifier: string): unknown {
  const hook = hostRuntime(dir).resolveId;
  const handler = typeof hook === 'function' ? hook : hook?.handler;
  return Reflect.apply(handler ?? (() => undefined), {}, [specifier]);
}

it.each([
  ['@kromatv/sdk', '@kromatv/module-sdk'],
  ['@kromatv/sdk/testing', '@kromatv/module-sdk/testing'],
  ['@kromatv/module-sdk/testing', '@kromatv/module-sdk/testing'],
  ['@kromatv/ui/testing', '@kromatv/ui/testing'],
  ['@kromatv/ui/kit/atoms/button', '@kromatv/ui/kit'],
  ['@kromatv/client/requests', '@kromatv/client/requests'],
])('reads %s from the host this SDK carries', (specifier, name) => {
  const dir = runtimeWith(name);

  expect(resolved(dir, specifier)).toBe(join(dir, `${name}.js`));
});

it.each(['react', 'zod', './notes'])('leaves %s to the project', (specifier) => {
  expect(resolved(runtimeWith('@kromatv/ui'), specifier)).toBeNull();
});

it('gives a page to draw on to a .test.tsx alone, of one module or of a set', () => {
  const { test } = moduleTests('/sdk/testing');

  expect(test?.setupFiles).toEqual(['/sdk/testing/setup.js']);
  expect(test?.projects).toEqual([
    {
      extends: true,
      test: {
        name: 'code',
        environment: 'node',
        include: ['ui/src/**/*.test.ts', 'modules/*/ui/src/**/*.test.ts'],
      },
    },
    {
      extends: true,
      test: {
        name: 'page',
        environment: 'jsdom',
        include: ['ui/src/**/*.test.tsx', 'modules/*/ui/src/**/*.test.tsx'],
      },
    },
  ]);
});
