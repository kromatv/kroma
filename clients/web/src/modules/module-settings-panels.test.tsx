// @vitest-environment jsdom
import { Text } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface Registered {
  host: object | null;
  panels: { id: string; moduleId: string; label: string; component: () => unknown }[];
}

const H = vi.hoisted((): Registered => ({ host: null, panels: [] }));

vi.mock('#web/modules/module-host-provider.component', () => ({
  useModuleSettingsPanels: () => ({ host: H.host, panels: H.panels }),
}));

import { ModuleSettingsPanels } from './module-settings-panels.component';

afterEach(() => {
  cleanup();
  H.host = null;
  H.panels = [];
});

function Quality() {
  return <Text>quality profiles</Text>;
}

function draw() {
  return render(
    onScreen(
      <ModuleSettingsPanels moduleId="tv.kroma.acquisition" heading={<Text>Settings</Text>} />,
    ),
  );
}

describe('<ModuleSettingsPanels>', () => {
  it('draws each panel a module registers under the heading', () => {
    H.host = {};
    H.panels = [
      { id: 'quality', moduleId: 'tv.kroma.acquisition', label: 'Quality', component: Quality },
    ];

    draw();

    expect(screen.getByText('Settings')).toBeTruthy();
    expect(screen.getByText('quality profiles')).toBeTruthy();
  });

  it('draws nothing while the module registers no panel', () => {
    H.host = {};

    const { container } = draw();

    expect(container.textContent).toBe('');
  });

  it('draws nothing before the module host is ready', () => {
    H.panels = [
      { id: 'quality', moduleId: 'tv.kroma.acquisition', label: 'Quality', component: Quality },
    ];

    const { container } = draw();

    expect(container.textContent).toBe('');
  });
});
