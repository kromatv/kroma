import { addCatalogs } from '@kromatv/core';
import { onScreen } from '@kromatv/ui/testing';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type ModuleHostState,
  ModuleHostStateProvider,
  type ModuleViewer,
  moduleContributions,
  NO_MODULE_HOST,
  useVisibleModuleNav,
} from './module-host';
import { ModuleRegistry, type ModuleNav } from './registry';

const DOWNLOADS: ModuleNav = {
  moduleId: 'tv.kroma.torrents',
  to: '/admin/downloads',
  label: 'nav.downloads',
  section: 'acquisition',
};
const VPN: ModuleNav = {
  moduleId: 'tv.kroma.vpn',
  to: '/admin/vpn',
  label: 'VPN',
  section: 'acquisition',
  requires: 'settings.manage',
};

let disposeCatalogs = (): void => undefined;

function Page() {
  return null;
}

function hostWith(state: Partial<ModuleHostState>): ModuleHostState {
  return { ...NO_MODULE_HOST, ...state };
}

afterEach(() => disposeCatalogs());

function visible(viewer: ModuleViewer | null, state: Partial<ModuleHostState>): string[] {
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) =>
    onScreen(<ModuleHostStateProvider value={hostWith(state)}>{children}</ModuleHostStateProvider>);
  const { result } = renderHook(() => useVisibleModuleNav(viewer), { wrapper });
  return result.current.map((entry) => entry.label);
}

describe('useVisibleModuleNav', () => {
  it("reads each label from its module's own catalog", () => {
    disposeCatalogs = addCatalogs('tv.kroma.torrents', { en: { 'nav.downloads': 'Downloads' } });

    expect(visible({ permissions: [] }, { nav: [DOWNLOADS] })).toEqual(['Downloads']);
  });

  it('keeps an entry whose right the viewer lacks, or whose module is off, out of sight', () => {
    const nav = [DOWNLOADS, VPN];

    expect(visible({ permissions: ['settings.manage'] }, { nav })).toEqual([
      'nav.downloads',
      'VPN',
    ]);
    expect(visible({ permissions: [] }, { nav })).toEqual(['nav.downloads']);
    expect(visible(null, { nav })).toEqual(['nav.downloads']);
    expect(visible(null, { nav, disabledIds: new Set(['tv.kroma.torrents']) })).toEqual([]);
  });
});

describe('NO_MODULE_HOST', () => {
  it('has nothing to refresh', async () => {
    await expect(NO_MODULE_HOST.refresh()).resolves.toBeUndefined();
  });
});

describe('moduleContributions', () => {
  it('collects every nav entry, page and panel the registry holds', () => {
    const registry = new ModuleRegistry().register({
      id: 'tv.kroma.notes',
      version: '1.0.0',
      routes: [{ path: 'notes', component: Page }],
      navItems: [{ to: '/notes', label: 'Notes' }],
      settingsPanels: [{ id: 'main', label: 'Main', component: Page }],
    });

    const contributions = moduleContributions(registry);

    expect(contributions.routes.map((route) => route.path)).toEqual(['notes']);
    expect(contributions.nav.map((entry) => entry.moduleId)).toEqual(['tv.kroma.notes']);
    expect(contributions.panels.map((panel) => panel.id)).toEqual(['main']);
  });

  it('is empty when the graph does not resolve', () => {
    const registry = new ModuleRegistry().register({
      id: 'tv.kroma.notes',
      version: '1.0.0',
      dependencies: { 'tv.kroma.ghost': '*' },
      navItems: [{ to: '/notes', label: 'Notes' }],
    });

    expect(moduleContributions(registry)).toEqual({ nav: [], routes: [], panels: [] });
  });
});
