import { describe, expect, it } from 'vitest';
import type { ListedModule } from './listed-module';
import { listed } from './listed-module.fixture';
import { relatedTo } from './related';

const ids = (modules: readonly ListedModule[]) => modules.map((m) => m.id);

const downloads = listed('downloads', {
  dependencies: { indexer: '^1' },
  optionalDependencies: { vpn: '*' },
});
const CATALOG = [
  downloads,
  listed('indexer'),
  listed('vpn'),
  listed('acquisition', { dependencies: { downloads: '^1' } }),
  listed('engine', { contributes: [{ point: 'downloads/client' }] }),
  listed('lights'),
];

describe('relatedTo', () => {
  it('tells what a module needs from what it goes with', () => {
    const { needs, worksWith } = relatedTo(downloads, CATALOG);

    expect(ids(needs)).toEqual(['indexer']);
    expect(ids(worksWith)).toEqual(['vpn', 'acquisition', 'engine']);
  });

  it('leads from an add-on to the module it adds to', () => {
    const engine = listed('engine', { contributes: [{ point: 'downloads/client' }] });

    expect(ids(relatedTo(engine, CATALOG).worksWith)).toEqual(['downloads']);
  });

  it('finds nothing for a module that stands alone', () => {
    expect(relatedTo(listed('lights'), CATALOG)).toEqual({ needs: [], worksWith: [] });
  });
});
