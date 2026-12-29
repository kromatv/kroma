// @vitest-environment jsdom
import { i18n } from '@kromatv/core';
import { SHARED_MODULES } from '@kromatv/module-sdk';
import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { lazyInModule } from './page-code';
import { DEFAULT_LOADERS } from './remote-loaders';
import { provideEntryShared, provideShared } from './shared-scope';

const SCOPES: Record<string, [() => Promise<object>, () => Promise<object>]> = {
  'react-native': [() => import('./scope/react-native'), () => import('react-native')],
  '@tanstack/react-query': [
    () => import('./scope/react-query'),
    () => import('@tanstack/react-query'),
  ],
  '@tanstack/react-router': [
    () => import('./scope/react-router'),
    () => import('@tanstack/react-router'),
  ],
  '@kromatv/ui': [() => import('./scope/ui'), () => import('@kromatv/ui')],
  '@kromatv/ui/kit': [() => import('./scope/ui-kit'), () => import('@kromatv/ui/kit')],
  '@kromatv/ui/tokens': [() => import('./scope/ui-tokens'), () => import('@kromatv/ui/tokens')],
  '@kromatv/module-sdk': [() => import('./scope/module-sdk'), () => import('@kromatv/module-sdk')],
  '@kromatv/core': [() => import('./scope/core'), () => import('@kromatv/core')],
  '@kromatv/core/react': [() => import('./scope/core-react'), () => import('@kromatv/core/react')],
  '@kromatv/client': [() => import('./scope/client'), () => import('@kromatv/client')],
  '@kromatv/client/query': [
    () => import('./scope/client-query'),
    () => import('@kromatv/client/query'),
  ],
  '@kromatv/i18n': [() => import('./scope/i18n'), () => import('@kromatv/i18n')],
  '@kromatv/i18n/react': [() => import('./scope/i18n-react'), () => import('@kromatv/i18n/react')],
};

const noop = () => undefined;

const keys = (ns: object) =>
  Object.keys(ns)
    .filter((k) => k !== 'default' && k !== '__esModule')
    .sort();

describe('the scope a runtime module receives', () => {
  for (const [specifier, [scope, barrel]] of Object.entries(SCOPES)) {
    it(`hands over every export of ${specifier}, as the same instances`, async () => {
      const given = await scope();
      const real = await barrel();

      expect(keys(given)).toEqual(keys(real));
      for (const key of keys(real)) {
        expect(Reflect.get(given, key)).toBe(Reflect.get(real, key));
      }
    });
  }
});

describe('the shared map the host builds', () => {
  it('provides the React of the page, with a lazy the host can fetch ahead', async () => {
    const { react } = await provideShared();

    expect(react).toEqual({ ...React, lazy: lazyInModule });
  });

  it('provides every shared specifier, with the members of the real module', async () => {
    const shared = await provideShared();

    for (const specifier of SHARED_MODULES) {
      expect(shared[specifier], specifier).toBeDefined();
    }
    const kit = await import('@kromatv/ui/kit');
    expect(Reflect.get(Object(shared['@kromatv/ui/kit']), 'Box')).toBe(kit.Box);
  });
});

describe('what an entry is handed before the full set', () => {
  it('is a light SDK when the entry only defines itself', async () => {
    const shared = await provideEntryShared([{ '@kromatv/module-sdk': ['defineModule'] }]);

    const sdk = await import('@kromatv/module-sdk');
    const given = Object(shared['@kromatv/module-sdk']);
    expect(Reflect.get(given, 'defineModule')).toBe(sdk.defineModule);
    expect(Reflect.get(given, 'Table')).toBeUndefined();
  });

  it('is the real SDK when the entry reads more of it', async () => {
    const shared = await provideEntryShared([
      { '@kromatv/module-sdk': ['defineModule'] },
      { '@kromatv/module-sdk': ['Table'] },
    ]);

    const sdk = await import('@kromatv/module-sdk');
    expect(Reflect.get(Object(shared['@kromatv/module-sdk']), 'Table')).toBe(sdk.Table);
  });

  it('is the domain of the client the entry reads', async () => {
    const shared = await provideEntryShared([{ '@kromatv/client/media': ['ItemId'] }]);

    expect(shared).toEqual({ '@kromatv/client/media': await import('@kromatv/client/media') });
  });

  it('leaves out a package the host does not provide', async () => {
    const shared = await provideEntryShared([{ 'left-pad': ['default'] }]);

    expect(shared).toEqual({});
  });
});

it('hands an entry its packages once the words on their way have landed', async () => {
  const reads = [{ '@kromatv/module-sdk': ['defineModule'] }];
  const steps: string[] = [];
  let land: (words: Record<string, string>) => void = noop;
  const words = new Promise<Record<string, string>>((resolve) => {
    land = resolve;
  });
  i18n.warm('en');
  i18n.register('notes', { en: () => words });

  const handed = DEFAULT_LOADERS.provideEntryShared(reads).then(() => steps.push('handed'));
  await provideEntryShared(reads);
  steps.push('landed');
  land({});
  await handed;

  expect(steps).toEqual(['landed', 'handed']);
});

it('imports an entry from the address it is served at', async () => {
  const entry = await DEFAULT_LOADERS.importRemote(
    'data:text/javascript,export default { id: "notes", version: "1.0.0" }',
  );

  expect(entry.default).toEqual({ id: 'notes', version: '1.0.0' });
});
