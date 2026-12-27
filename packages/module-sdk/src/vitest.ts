import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { configDefaults, type ViteUserConfig } from 'vitest/config';
import { kromaModule } from '../vite';
import { sharedKey } from './shared';

const HELPERS = new Map([
  ['@kromatv/sdk/testing', '@kromatv/module-sdk/testing'],
  ['@kromatv/module-sdk/testing', '@kromatv/module-sdk/testing'],
  ['@kromatv/ui/testing', '@kromatv/ui/testing'],
]);

const TESTS = ['ui/src', 'modules/*/ui/src'];

/** Resolves what the host shares with a page to the copies built beside this
 *  file, so a test runs the same code a server draws the page with. */
export function hostRuntime(dir: string): Plugin {
  return {
    name: 'kroma:host-runtime',
    enforce: 'pre',
    resolveId(specifier) {
      const key = HELPERS.get(specifier) ?? sharedKey(specifier);
      const file = key === null ? null : join(dir, `${key}.js`);
      return file !== null && existsSync(file) ? file : null;
    },
  };
}

const project = (name: string, environment: 'node' | 'jsdom', extension: string) => ({
  extends: true as const,
  test: { name, environment, include: TESTS.map((root) => `${root}/**/*.test.${extension}`) },
});

/** The Vitest configuration that runs a module's page tests against the host
 *  this SDK carries, for the module in the current folder or for each one under
 *  `modules/`. A `.test.tsx` has a page to draw on, a `.test.ts` has none, and
 *  every test starts clean. `dir` is where the built host is. */
export function moduleTests(dir: string = import.meta.dirname): ViteUserConfig {
  return {
    plugins: [kromaModule(), hostRuntime(dir)],
    test: {
      environmentOptions: { jsdom: { url: 'http://localhost/' } },
      exclude: [...configDefaults.exclude, '**/target/**'],
      setupFiles: [join(dir, 'setup.js')],
      pool: 'threads',
      projects: [project('code', 'node', 'ts'), project('page', 'jsdom', 'tsx')],
    },
  };
}

export default moduleTests();
