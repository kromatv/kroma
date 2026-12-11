// @vitest-environment jsdom
import { Text } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createEventBus } from './bus';
import type { KromaHost } from './host';
import { ModuleHostStateProvider, type ModuleHostState, NO_MODULE_HOST } from './module-host';
import { ModuleSettingsPanels } from './module-settings-panels.component';
import type { ModulePanel } from './registry';

afterEach(cleanup);

const HOST: KromaHost = {
  api: { get: () => Promise.reject(new Error('offline')), listModules: () => Promise.resolve([]) },
  auth: { userId: 'u1', can: () => true },
  i18n: { t: (key) => key, locale: 'en' },
  nav: { navigate: () => undefined },
  bus: createEventBus(),
  getModuleApi: () => undefined,
};

function Quality() {
  return <Text>quality profiles</Text>;
}

const QUALITY: ModulePanel = {
  id: 'quality',
  moduleId: 'tv.kroma.acquisition',
  label: 'Quality',
  component: Quality,
};

function hostWith(host: KromaHost | null, panels: ModulePanel[]): ModuleHostState {
  return { ...NO_MODULE_HOST, host, panels };
}

function draw(host: KromaHost | null, panels: ModulePanel[]) {
  return render(
    onScreen(
      <ModuleHostStateProvider value={hostWith(host, panels)}>
        <ModuleSettingsPanels moduleId="tv.kroma.acquisition" heading={<Text>Settings</Text>} />
      </ModuleHostStateProvider>,
    ),
  );
}

describe('<ModuleSettingsPanels>', () => {
  it('draws each panel a module registers under the heading', () => {
    draw(HOST, [QUALITY]);

    expect(screen.getByText('Settings')).toBeTruthy();
    expect(screen.getByText('quality profiles')).toBeTruthy();
  });

  it("leaves out another module's panels", () => {
    const { container } = draw(HOST, [{ ...QUALITY, moduleId: 'tv.kroma.torrents' }]);

    expect(container.textContent).toBe('');
  });

  it('draws nothing while the module registers no panel', () => {
    const { container } = draw(HOST, []);

    expect(container.textContent).toBe('');
  });

  it('draws nothing before the module host is ready', () => {
    const { container } = draw(null, [QUALITY]);

    expect(container.textContent).toBe('');
  });
});
