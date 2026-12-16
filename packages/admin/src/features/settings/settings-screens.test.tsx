// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import { KitProvider } from '@kromatv/ui/kit';
import { cleanup, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import {
  GeneralSettingsScreen,
  TranscoderSettingsScreen,
} from '#admin/features/settings/settings-screens.component';

afterEach(cleanup);

const OWNER = User.parse({
  id: 'u-0',
  email: 'owner@example.test',
  username: 'owner',
  permissions: ['settings.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

function settings(view: string, row: string) {
  return {
    view,
    groups: [
      {
        title: 'Server',
        rows: [{ key: 'name', label: row, kind: 'value', value: 'Living room', applied: true }],
      },
    ],
  };
}

interface Page {
  view: string;
  Screen: ComponentType;
  title: string;
  row: string;
}

const PAGES: readonly Page[] = [
  { view: 'general', Screen: GeneralSettingsScreen, title: 'General', row: 'Server name' },
  {
    view: 'transcoder',
    Screen: TranscoderSettingsScreen,
    title: 'Transcoding',
    row: 'Hardware acceleration',
  },
];

describe('the settings pages of the server', () => {
  it.each(PAGES)('draws the $view view under its title', async ({ view, Screen, title, row }) => {
    const client = answeringClient({ 'GET /admin/settings': settings(view, row) });
    render(
      <ConsoleStage client={client} user={OWNER}>
        <KitProvider>
          <Screen />
        </KitProvider>
      </ConsoleStage>,
    );

    expect(await screen.findByText(row)).toBeTruthy();
    expect(screen.getByText(title)).toBeTruthy();
  });
});
