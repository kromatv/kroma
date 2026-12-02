import { defineModule, ModuleRegistry, type SlotName } from '@kromatv/module-sdk';
import { describe, expect, it } from 'vitest';
import { useAcquisitionApi } from './api.hook';
import acquisitionModule from './module';

const CORE_SLOTS: SlotName[] = [
  'library.upgrades',
  'requests.detail',
  'monitoring.detail',
  'monitoring.search',
  'requests.episode.progress',
];

describe('acquisitionModule', () => {
  it('takes its identity and its dependency from the shared manifest', () => {
    expect(acquisitionModule.id).toBe('tv.kroma.acquisition');
    expect(acquisitionModule.dependencies).toEqual({ 'tv.kroma.torrents': '>=0.7.20' });
  });

  it('fills every core slot only this module can answer', () => {
    const torrents = defineModule({ id: 'tv.kroma.torrents', version: '0.7.20' }, {});
    const registry = new ModuleRegistry().register(torrents).register(acquisitionModule);

    const filled = CORE_SLOTS.filter((slot) =>
      registry.slotsFor(slot).some((entry) => entry.moduleId === acquisitionModule.id),
    );

    expect(filled).toEqual([
      'library.upgrades',
      'requests.detail',
      'monitoring.detail',
      'monitoring.search',
    ]);
  });

  it('derives its nav link from the route it points at', () => {
    expect(acquisitionModule.routes?.map((r) => r.path)).toEqual(['acquisition']);
    expect(acquisitionModule.navItems).toEqual([
      {
        label: 'nav.acquisition',
        icon: 'magnet',
        section: 'acquisition',
        requires: 'settings.manage',
        to: '/admin/acquisition',
      },
    ]);
  });
});

describe('useAcquisitionApi', () => {
  it('binds an explicit id, because the torrents module calls this API too', () => {
    expect(useAcquisitionApi.name).toBe('useBoundModuleApi');
  });
});
