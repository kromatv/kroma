// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import { layout } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/console.fixture';
import { DashboardScreen } from '#admin/dashboard.component';
import { BUSY_SERVER } from '#admin/dashboard.fixture';

afterEach(cleanup);

const OWNER = User.parse({
  id: 'u-0',
  email: 'owner@example.test',
  username: 'owner',
  permissions: ['users.manage', 'library.manage', 'settings.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

function stage(answers: Readonly<Record<string, unknown>>, user: User | null = OWNER) {
  render(
    <ConsoleStage client={answeringClient(answers)} user={user}>
      <DashboardScreen notice="Finish the setup" />
    </ConsoleStage>,
  );
}

function measureEveryBox() {
  for (const node of document.querySelectorAll('*')) {
    if (Reflect.get(node, '__reactLayoutHandler')) {
      layout(node, { width: 1000, height: 600 });
    }
  }
}

describe('the dashboard', () => {
  it('shows who is watching what, and what the server re-encodes for it', async () => {
    stage(BUSY_SERVER);

    expect(await screen.findByRole('heading', { name: 'Dune Part Two' })).toBeTruthy();
    expect(await screen.findByText('EAC3 5.1 → AAC')).toBeTruthy();
    expect(await screen.findByText('24.5 Mb/s')).toBeTruthy();
    expect(screen.getByText('Finish the setup')).toBeTruthy();
  });

  it('tells an owner a build of this version is out and what is missing from the library', async () => {
    stage(BUSY_SERVER);

    expect(await screen.findByText('KROMA 0.1.40, build 7, is available')).toBeTruthy();
    expect(await screen.findByText('3 missing')).toBeTruthy();
  });

  it('ranks the viewers six to a page, and lists the most watched titles', async () => {
    stage(BUSY_SERVER);
    await screen.findByText('Totals: Films 3.0 h · TV 4.0 h');
    await screen.findByText('2');

    measureEveryBox();

    expect(screen.getByText('viewer-6')).toBeTruthy();
    expect(screen.queryByText('viewer-7')).toBeNull();
    expect(screen.getByText('9 plays · 4 viewers')).toBeTruthy();
  });

  it('draws the server load from the samples when it sends no averages', async () => {
    stage(BUSY_SERVER);

    expect(await screen.findByText(/KROMA Server 39\.5/)).toBeTruthy();
  });

  it('shows an admin who manages nothing an empty console', async () => {
    stage({ '/admin/stats/top-users': { users: [] } }, null);

    expect(await screen.findByText('Nothing playing right now.')).toBeTruthy();
    expect(await screen.findByText('No account has watched anything in this window.')).toBeTruthy();
    expect(screen.queryByText(/missing/)).toBeNull();
  });
});
