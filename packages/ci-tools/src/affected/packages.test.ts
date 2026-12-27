import { expect, it } from 'vitest';
import { packagesOf } from './packages';
import { manifest, treeOf } from './tree.fixture';

it('reads what each workspace exports and the aliases it gives itself', () => {
  const tree = treeOf({
    'package.json': manifest({ name: 'kroma' }),
    'packages/ui/package.json': manifest({
      name: '@kromatv/ui',
      exports: { './kit': { browser: './src/kit.web.ts', default: './src/kit.ts' }, './off': null },
      imports: { '#ui/*': './src/*' },
    }),
    'packages/seal/package.json': manifest({ name: '@kromatv/seal', exports: './src/index.ts' }),
  });

  const packages = packagesOf(tree);

  expect(packages).toEqual([
    {
      dir: 'packages/ui',
      name: '@kromatv/ui',
      exports: { './kit': ['./src/kit.web.ts', './src/kit.ts'], './off': [] },
      imports: { '#ui/*': ['./src/*'] },
    },
    {
      dir: 'packages/seal',
      name: '@kromatv/seal',
      exports: { '.': ['./src/index.ts'] },
      imports: {},
    },
  ]);
});

it('lets a workspace that lists no export be imported from anywhere, through its main', () => {
  const tree = treeOf({
    'clients/build-info/package.json': manifest({ name: '@kromatv/build-info', main: 'about.ts' }),
    'clients/tv-build/package.json': manifest({ name: '@kromatv/tv-build' }),
  });

  const packages = packagesOf(tree);

  expect(packages.map((own) => own.exports)).toEqual([
    { '.': ['about.ts'], './*': ['*'] },
    { '.': ['index'], './*': ['*'] },
  ]);
});
