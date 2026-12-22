import { StoreCatalog } from '@kromatv/client/modules';
import { describe, expect, it } from 'vitest';
import { catalogOf, catalogRow, heldModule } from '#admin/features/modules/module-store.fixture';
import { isWithdrawn } from '#admin/features/modules/module-withdrawn';

const LISTED = heldModule('tv.kroma.together', {
  origin: { kind: 'registry', installedAt: 0, localBuild: false, official: true },
});
const UPLOADED = heldModule('tv.kroma.together', {
  origin: { kind: 'upload', installedAt: 0, localBuild: false, official: false },
});
const OTHERS = [catalogRow('tv.kroma.vpn')];

describe('isWithdrawn', () => {
  it('holds for a module no registry lists any more', () => {
    expect(isWithdrawn(LISTED, catalogOf(OTHERS))).toBe(true);
  });

  it('does not hold while a registry lists it', () => {
    const catalog = catalogOf([...OTHERS, catalogRow('tv.kroma.together')]);

    expect(isWithdrawn(LISTED, catalog)).toBe(false);
  });

  it('does not hold for a module that never came from a registry', () => {
    expect(isWithdrawn(UPLOADED, catalogOf(OTHERS))).toBe(false);
    expect(isWithdrawn(heldModule('tv.kroma.together'), catalogOf(OTHERS))).toBe(false);
  });

  it('waits for every registry to answer', () => {
    const catalog = catalogOf(OTHERS);
    const [official] = catalog.registries;
    const unanswered = {
      ...catalog,
      registries: [...catalog.registries, { ...official, name: 'Friends', error: 'HTTP 503' }],
    };

    expect(isWithdrawn(LISTED, StoreCatalog.parse(unanswered))).toBe(false);
    expect(isWithdrawn(LISTED, catalogOf([]))).toBe(false);
    expect(isWithdrawn(LISTED, null)).toBe(false);
  });
});
