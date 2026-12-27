import { describe, expect, it } from 'vitest';
import type { Package } from './packages';
import { resolver } from './resolve';

const ui: Package = {
  dir: 'packages/ui',
  name: '@kromatv/ui',
  exports: {
    '.': ['./src/index.ts'],
    './kit/*': ['./src/kit/*.tsx'],
    './css': ['./ui.css'],
    './words/*/list': ['./src/words/*.json'],
  },
  imports: { '#ui/*': ['./src/*'] },
};
const site: Package = {
  dir: 'apps/www',
  name: '@kromatv/site',
  exports: { '.': ['index'], './*': ['*'] },
  imports: { '#site/*': ['./src/*'] },
};
const lingua: Package = { ...site, dir: 'apps/lingua', name: '@kromatv/lingua' };

const FILES = [
  'packages/ui/ui.css',
  'packages/ui/src/index.ts',
  'packages/ui/src/kit/card.tsx',
  'packages/ui/src/kit/glow.web.tsx',
  'packages/ui/src/kit/glow.tsx',
  'packages/ui/src/words/en.json',
  'packages/ui/src/words/fr.json',
  'packages/tv/src/home/index.ts',
  'apps/www/src/page.tsx',
  'apps/lingua/src/page.tsx',
  'apps/www/vite/site.ts',
];

const resolve = resolver(FILES, [ui, site, lingua]);

describe('resolver', () => {
  it.each([
    ['a neighbour without its extension', './kit/card', ['packages/ui/src/kit/card.tsx']],
    ['a neighbour by its full name', './kit/card.tsx', ['packages/ui/src/kit/card.tsx']],
    ['a file asked for with a query', './kit/card.tsx?raw', ['packages/ui/src/kit/card.tsx']],
    [
      'a TypeScript file spelled as the JavaScript it becomes',
      './index.js',
      ['packages/ui/src/index.ts'],
    ],
    [
      'both halves of a file split by platform',
      './kit/glow',
      ['packages/ui/src/kit/glow.web.tsx', 'packages/ui/src/kit/glow.tsx'],
    ],
    ['the index of a folder', '../../tv/src/home', ['packages/tv/src/home/index.ts']],
    [
      'every file a glob matches',
      './words/*.json',
      ['packages/ui/src/words/en.json', 'packages/ui/src/words/fr.json'],
    ],
    ['what a package exports by pattern', '@kromatv/ui/kit/card', ['packages/ui/src/kit/card.tsx']],
    [
      'what a pattern closes on both sides',
      '@kromatv/ui/words/fr/list',
      ['packages/ui/src/words/fr.json'],
    ],
    ['a package by its name alone', '@kromatv/ui', ['packages/ui/src/index.ts']],
    [
      'any file of a package that lists no export',
      '@kromatv/site/vite/site',
      ['apps/www/vite/site.ts'],
    ],
    ['an alias of its own package', '#ui/kit/card', ['packages/ui/src/kit/card.tsx']],
    ['an alias every bundler defines', '#tv/home', ['packages/tv/src/home/index.ts']],
  ])('finds %s', (_case, specifier, files) => {
    expect(resolve('packages/ui/src/app.ts', specifier)).toEqual(files);
  });

  it('reads an alias two packages share as the one of the file that wrote it', () => {
    const own = resolve('apps/lingua/src/app.tsx', '#site/page');
    const elsewhere = resolve('packages/site-kit/src/app.tsx', '#site/page');

    expect(own).toEqual(['apps/lingua/src/page.tsx']);
    expect(elsewhere).toEqual(['apps/www/src/page.tsx', 'apps/lingua/src/page.tsx']);
  });

  it('finds nothing for what is not in the repository', () => {
    const found = ['./gone', '@kromatv/nobody', '@kromatv/ui/words/list', '#none/x'].map(
      (specifier) => resolve('packages/ui/src/app.ts', specifier),
    );

    expect(found).toEqual([[], [], [], []]);
  });
});
