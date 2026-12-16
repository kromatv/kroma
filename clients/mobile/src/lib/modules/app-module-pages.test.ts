import type { ModuleNav } from '@kromatv/module-sdk';
import { describe, expect, it } from 'vitest';
import { appModulePages } from './app-module-pages';

const LIGHTS: ModuleNav = {
  moduleId: 'tv.kroma.lights',
  to: '/lights',
  label: 'Lights',
  icon: 'lights',
  section: 'library',
};
const DOWNLOADS: ModuleNav = {
  moduleId: 'tv.kroma.torrents',
  to: '/admin/downloads',
  label: 'Downloads',
  icon: 'download',
  section: 'acquisition',
};
const NOTES: ModuleNav = { moduleId: 'tv.acme.notes', to: '/notes/today', label: 'Notes' };

describe('appModulePages', () => {
  it('lists the pages outside the console in their order, each on its app screen', () => {
    expect(appModulePages([NOTES, DOWNLOADS, LIGHTS])).toEqual([
      { key: 'tv.acme.notes:/notes/today', label: 'Notes', icon: 'apps', href: '/m/notes/today' },
      { key: 'tv.kroma.lights:/lights', label: 'Lights', icon: 'bulb', href: '/m/lights' },
    ]);
  });

  it('lists nothing when every page is in the console', () => {
    expect(appModulePages([DOWNLOADS])).toEqual([]);
  });
});
