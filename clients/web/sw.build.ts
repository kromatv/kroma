import { fileURLToPath } from 'node:url';
import { productMessage } from '@kromatv/build-info';
import type { StandaloneScriptOptions } from '@kromatv/bundler/standalone-script';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

/**
 * How the Web Push service worker is compiled.
 *
 * Named here rather than inline in the Vite config so `src/sw.test.ts` can
 * compile the exact artefact that ships, rather than test against a second,
 * hand-copied target that could drift from it.
 */
export const swScript: StandaloneScriptOptions = {
  entry: fileURLToPath(new URL('./src/sw.ts', import.meta.url)),
  outfile: fileURLToPath(new URL('./public/sw.js', import.meta.url)),
  // A service worker only ever runs in a browser new enough to have one, so the
  // floor is what those engines parse rather than anything about old TVs.
  esbuild: {
    target: ['chrome90', 'firefox90', 'safari15'],
    define: { UNOPENED_PUSH: JSON.stringify(productMessage(repoRoot, 'push.unopened')) },
  },
};
