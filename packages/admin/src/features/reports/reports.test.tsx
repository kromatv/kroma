// @vitest-environment jsdom

import { type Permission, User } from '@kromatv/client/accounts';
import type { Report } from '@kromatv/client/reports';
import { Toaster } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { ConsoleModalHosts } from '#admin/app/console-provider.component';
import { ReportsScreen } from '#admin/features/reports/reports.component';
import { filed } from '#admin/features/reports/reports.fixture';

afterEach(cleanup);

const member = (permissions: readonly Permission[]) =>
  User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });

const DUNE = filed({ id: 'r1', title: 'Dune', message: 'Wrong poster' });
const QUEUE = [
  DUNE,
  filed({ id: 'r2', title: 'Arrival', category: 'audio', status: 'resolved' }),
  filed({ id: 'r3', title: 'Severance', category: 'video', kind: 'show' }),
];
const COUNTS = { total: 3, open: 2, resolved: 1, dismissed: 0 };

interface Queue {
  reports?: readonly Report[];
  answers?: Readonly<Record<string, unknown>>;
  permissions?: readonly Permission[];
}

function queue({ reports = QUEUE, answers = {}, permissions = ['reports.manage'] }: Queue = {}) {
  const heard: string[] = [];
  const client = answeringClient(
    { '/admin/reports': { reports, counts: COUNTS }, ...answers },
    heard,
  );
  render(
    <ConsoleStage client={client} user={member(permissions)}>
      <ReportsScreen />
      <ConsoleModalHosts />
      <Toaster />
    </ConsoleStage>,
  );
  return heard;
}

async function opened(title: string) {
  fireEvent.click(await screen.findByText(title));
  return screen.findByText('Reported by');
}

describe('the reports queue', () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  afterEach(() => {
    windowWidth(0);
  });

  it('opens on the reports still waiting for someone', async () => {
    queue();

    expect(await screen.findByText('Dune')).toBeTruthy();
    expect(screen.getByText('Severance')).toBeTruthy();
    expect(screen.queryByText('Arrival')).toBeNull();
  });

  it('narrows to one category from its chip', async () => {
    queue();
    await screen.findByText('Dune');

    fireEvent.click(screen.getByRole('button', { name: /Video/ }));

    expect(screen.queryByText('Dune')).toBeNull();
    expect(screen.getByText('Severance')).toBeTruthy();
  });

  it('shows the ones already dealt with from the state chips', async () => {
    queue();
    await screen.findByText('Dune');

    fireEvent.click(screen.getByRole('button', { name: /Resolved/ }));

    expect(screen.getByText('Arrival')).toBeTruthy();
    expect(screen.queryByText('Dune')).toBeNull();
  });

  it('says so when the only report is one the filters leave out', async () => {
    queue({ reports: [filed({ id: 'r2', title: 'Arrival', status: 'resolved' })] });

    expect(await screen.findByText('No matching reports')).toBeTruthy();
  });

  it('says so when nothing was ever reported', async () => {
    queue({ reports: [] });

    expect(await screen.findByText('No reports yet')).toBeTruthy();
  });
});

describe('the reports queue on a phone', () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('keeps the search and one filter button on a line, the chips in its sheet', async () => {
    windowWidth(390);
    queue();
    await screen.findByText('Dune');

    expect(screen.queryByRole('button', { name: /Resolved/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.click(await screen.findByRole('button', { name: /Resolved/ }));

    expect(screen.getByText('Arrival')).toBeTruthy();
    expect(screen.queryByText('Dune')).toBeNull();
  });

  it('lists each report as a row: its title, then its category, author and date, its state last', async () => {
    windowWidth(390);
    const day = new Date(DUNE.createdAt).toLocaleDateString();

    queue();

    expect(await screen.findByText('Dune')).toBeTruthy();
    expect(screen.getByText(`Incorrect information · Ana · ${day}`)).toBeTruthy();
    expect(screen.getAllByText('Open')).toHaveLength(2);
    expect(screen.queryByText('Category')).toBeNull();
  });

  it('opens a report from its row', async () => {
    windowWidth(390);
    queue();

    await opened('Dune');

    expect(screen.getByText('Wrong poster')).toBeTruthy();
  });

  it('says so when nothing was ever reported', async () => {
    windowWidth(390);

    queue({ reports: [] });

    expect(await screen.findByText('No reports yet')).toBeTruthy();
    expect(screen.queryByText('Category')).toBeNull();
  });
});

describe('a report opened from the queue', () => {
  it('shows what was said and links to the title', async () => {
    queue();

    await opened('Dune');

    expect(screen.getByText('Wrong poster')).toBeTruthy();
    const link = screen.getByRole('link', { name: /View title/ });
    expect(link.getAttribute('href')).toBe('/movies/r1-title');
  });

  it('resolves it on the server and says so', async () => {
    const heard = queue({
      answers: { '/admin/reports/r1/resolve': { ...DUNE, status: 'resolved' } },
    });
    await opened('Dune');

    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));

    expect(await screen.findByText('“Dune” resolved')).toBeTruthy();
    expect(heard).toContain('POST /admin/reports/r1/resolve');
    expect(await screen.findByRole('button', { name: 'Reopen' })).toBeTruthy();
  });

  it('keeps it open when the server refuses, and says the action failed', async () => {
    queue();
    await opened('Dune');

    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));

    expect(await screen.findByText('Action failed')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Resolve' })).toBeTruthy());
  });

  it('deletes it and closes', async () => {
    const heard = queue({ answers: { '/admin/reports/r1': {} } });
    await opened('Dune');

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('“Dune” deleted')).toBeTruthy();
    expect(heard).toContain('DELETE /admin/reports/r1');
  });

  it('offers no triage to a viewer who may not manage reports', async () => {
    queue({ permissions: ['users.manage'] });

    await opened('Dune');

    expect(screen.queryByRole('button', { name: 'Resolve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });
});
