// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import { ServerInfo } from '@kromatv/client/media';
import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  answeringClient,
  ConsoleStage,
  measureEveryBox,
} from '#admin/shared/platform/console.fixture';
import { DashboardScreen } from '#admin/features/dashboard/dashboard.component';
import { BUSY_SERVER } from '#admin/features/dashboard/dashboard.fixture';
import { AdminContext } from '#admin/shared/platform/shell-context';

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

    measureEveryBox(document);

    expect(screen.getByText('viewer-6')).toBeTruthy();
    expect(screen.queryByText('viewer-7')).toBeNull();
    expect(screen.getByText('9 plays · 4 viewers')).toBeTruthy();
  });

  it('turns to the viewers left for the second page', async () => {
    stage(BUSY_SERVER);
    await screen.findByText('Totals: Films 3.0 h · TV 4.0 h');
    await screen.findByText('2');
    measureEveryBox(document);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    measureEveryBox(document);

    expect(screen.getByText('viewer-7')).toBeTruthy();
    expect(screen.queryByText('viewer-6')).toBeNull();
  });

  it('draws the server load from the samples when it sends no averages', async () => {
    stage(BUSY_SERVER);

    expect(await screen.findByText(/KROMA Server 39\.5/)).toBeTruthy();
  });

  it('shows an admin who manages nothing an empty console', async () => {
    stage({ '/admin/sessions': { sessions: [] }, '/admin/stats/top-users': { users: [] } }, null);

    expect(await screen.findByText('Nothing playing right now.')).toBeTruthy();
    expect(await screen.findByText('No account has watched anything in this window.')).toBeTruthy();
    expect(screen.queryByText(/missing/)).toBeNull();
  });
});

const ATTIC = ServerInfo.parse({
  name: 'Attic',
  hostname: 'attic.local',
  version: '1.4.0',
  uptimeSec: 3600,
  online: true,
  sessions: 2,
});

const NAMED = { serverInfo: ATTIC };

function stageNamed() {
  render(
    <AdminContext value={NAMED}>
      <ConsoleStage client={answeringClient(BUSY_SERVER)} user={OWNER}>
        <DashboardScreen notice="Finish the setup" />
      </ConsoleStage>
    </AdminContext>,
  );
}

describe('the dashboard heading', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('names the server after the page where there is room', async () => {
    windowWidth(1200);
    stageNamed();

    expect((await screen.findByRole('heading', { name: /Attic/ })).textContent).toMatch(
      /^Attic\s+Dashboard$/,
    );
  });

  it('names the server small over the page on a phone, so the title keeps to its line', async () => {
    windowWidth(390);
    stageNamed();

    expect(await screen.findByText('Attic')).toBeTruthy();
    expect(screen.getAllByRole('heading')[0]?.textContent).toBe('Dashboard');
  });
});

function openHistoryFilters() {
  const heading = screen.getByRole('heading', { name: 'Playback history' });
  const band = heading.parentElement?.parentElement ?? document.body;
  fireEvent.click(within(band).getByRole('button'));
}

describe('the filters of a panel on a phone', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('stand behind one button that reads the period shown', async () => {
    windowWidth(390);
    stage(BUSY_SERVER);
    await screen.findByText('Dune Part Two');

    openHistoryFilters();

    const sheet = within(await screen.findByRole('dialog', { name: 'Filters' }));
    expect(sheet.getByRole('combobox', { name: /^Type/ })).toBeTruthy();
    expect(sheet.getByRole('combobox', { name: /^User/ })).toBeTruthy();
    expect(sheet.getByRole('combobox', { name: /^Period/ })).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Show results' })).toBeTruthy();
  });

  it('go back to where they started from the sheet', async () => {
    windowWidth(390);
    stage(BUSY_SERVER);
    await screen.findByText('Dune Part Two');
    openHistoryFilters();
    fireEvent.click(await screen.findByRole('combobox', { name: /^Period/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Last 7 days' }));
    const reset = await screen.findByRole('button', { name: 'Reset' });
    expect(screen.getByRole('combobox', { name: /^Period/ }).textContent).toContain('Last 7 days');

    fireEvent.click(reset);

    expect(screen.getByRole('combobox', { name: /^Period/ }).textContent).toContain('Last 30 days');
  });
});
