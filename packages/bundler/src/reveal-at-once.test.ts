import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { build } from 'vite';
import { expect, it } from 'vitest';
import { revealAtOnce } from './reveal-at-once';

const reactDom = dirname(createRequire(import.meta.url).resolve('react-dom/package.json'));
const CLIENT = join(reactDom, 'cjs/react-dom-client.production.js');

const built = (input: string, load?: () => string) =>
  build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, minify: false, rolldownOptions: { input } },
    plugins: [revealAtOnce(), load ? { name: 'given', load } : []],
  });

it('has the installed React hold nothing that comes out of a loading state', async () => {
  const output = JSON.stringify(await built(CLIENT));

  expect(output).toContain('globalMostRecentFallbackTime + 0 - now()');
  expect(output).not.toContain('+ 300 - now()');
});

it('fails the build of a React that holds it another way', async () => {
  await expect(built(CLIENT, () => 'export const held = 300;')).rejects.toThrow(
    'react-dom no longer reads',
  );
});
