import { StorePlan } from '@kromatv/client/modules';
import { describe, expect, it } from 'vitest';
import { planWords } from '#admin/features/modules/module-plan-words';
import { catalogRow } from '#admin/features/modules/module-store.fixture';

const catalog = [
  catalogRow('tv.kroma.vpn', { name: 'VPN', translations: { fr: { name: 'Réseau privé' } } }),
  catalogRow('tv.kroma.scene', { name: 'Scene', translations: { fr: { name: 'Noms' } } }),
];

const PLAN = StorePlan.parse({
  requested: 'tv.kroma.vpn',
  modules: [
    { id: 'tv.kroma.vpn', name: 'VPN', version: '1.0.0', requested: true },
    { id: 'tv.x.other', name: 'Other', version: '1.0.0', requested: false },
  ],
  optional: [
    { id: 'tv.kroma.scene', name: 'Scene', version: '1.0.0', for: 'VPN', suggested: false },
    { id: 'tv.x.alone', name: 'Alone', version: '1.0.0', suggested: false },
  ],
  missing: [{ point: 'dns', for: 'Other' }],
  totalSize: 0,
});

describe('planWords', () => {
  it("names the modules of a plan and who asks for them in the reader's language", () => {
    const plan = planWords(catalog, 'fr').plan(PLAN);

    expect(plan.modules.map(({ name }) => name)).toEqual(['Réseau privé', 'Other']);
    expect(plan.optional[0]).toMatchObject({ name: 'Noms', for: 'Réseau privé' });
    expect(plan.missing).toEqual([{ point: 'dns', for: 'Other' }]);
  });

  it('names nobody for an optional module nothing asks for', () => {
    const [, alone] = planWords(catalog, 'fr').optional(PLAN.optional);

    expect(alone).toMatchObject({ name: 'Alone' });
    expect(alone?.for).toBeUndefined();
  });

  it('keeps the name the server gave a module the catalog does not hold', () => {
    expect(planWords(catalog, 'fr').nameOf('tv.x.other', 'Other')).toBe('Other');
  });
});
