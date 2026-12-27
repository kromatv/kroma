import { describe, expect, it } from 'vitest';
import { literals, type Names, valueImports } from './links';
import type { Resolve } from './resolve';

const spelled: Resolve = (_from, specifier) => [specifier];
const ours: Resolve = (_from, specifier) => (/^[.#@]/.test(specifier) ? [specifier] : []);

const named = (names: (resolve: Resolve) => Names, source: string) =>
  names(spelled)('packages/tv/src/home.tsx', source);

describe('literals', () => {
  it.each([
    ['an import', "import { a, type B } from './a';", './a'],
    ['an import over several lines', "import {\n  a,\n  b,\n} from '#tv/a';", '#tv/a'],
    ['an import for its effects', "import './polyfill';", './polyfill'],
    ['an import of the folder it is in', "import { a } from '.';", '.'],
    ['a re-export', "export * from '@kromatv/ui';", '@kromatv/ui'],
    ['a lazy import', "const page = () => import('./page');", './page'],
    ['a mock of a package', "vi.mock('@kromatv/core/auth');", '@kromatv/core/auth'],
    ['a route whose name holds a dollar', "import { Route } from './movie.$id';", './movie.$id'],
    ['a URL', "new URL('../fixtures/a.bin', import.meta.url);", '../fixtures/a.bin'],
    ['a path built from a variable', 'read(`./words/${locale}.json`);', './words/*.json'],
    [
      'the runtime its JSX compiles to',
      '/** @jsxImportSource @kromatv/widgets */',
      '@kromatv/widgets/jsx-dev-runtime',
    ],
  ])('finds %s', (_case, source, target) => {
    expect(named(literals, source)).toEqual([target]);
  });

  it.each([
    ['an import of types', "import type { A } from './a';\nexport type { B } from './b';"],
    ['a package it only mentions', "const SHARED = ['@kromatv/ui/kit'];"],
    ['a package of somebody else', "import React from 'react';"],
  ])('leaves out %s', (_case, source) => {
    expect(literals(ours)('a.ts', source)).toEqual([]);
  });

  it('names the catalog of each message', () => {
    const source = "t('player.resume');\nt(`admin.users.${role}`);";

    expect(named(literals, source)).toEqual(['catalog:player', 'catalog:admin']);
  });
});

describe('valueImports', () => {
  it('follows what runs, and not a mock, a path or a type', () => {
    const source = [
      "import { a } from './a';",
      "vi.mock('./b');",
      "new URL('./c', import.meta.url);",
      "let d: typeof import('./d');",
      "await import('./e');",
    ].join('\n');

    expect(named(valueImports, source)).toEqual(['./a', './e']);
  });
});
