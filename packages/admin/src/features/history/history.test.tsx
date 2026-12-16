// @vitest-environment jsdom

import { type Permission, User } from '@kromatv/client/accounts';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { HistoryScreen } from '#admin/features/history/history.component';
import type { HistorySearch } from '#admin/features/history/history-query';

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

const play = (id: string, title: string) => ({
  id,
  username: 'maxime',
  kind: 'movie',
  title,
  startedAt: 1_700_000_000,
  endedAt: 1_700_003_600,
  watchedMs: 3_600_000,
});

const LOG = {
  '/admin/stats/plays': { plays: [play('p1', 'Dune'), play('p2', 'Arrival')], total: 120 },
  '/admin/users': { users: [], libraryCount: 0 },
  '/admin/libraries': { libraries: [] },
};

function history(search: HistorySearch, permissions: readonly Permission[] = ['users.manage']) {
  const onSearchChange = vi.fn();
  render(
    <ConsoleStage client={answeringClient(LOG)} user={member(permissions)}>
      <HistoryScreen search={search} onSearchChange={onSearchChange} />
    </ConsoleStage>,
  );
  return onSearchChange;
}

describe('the watch history screen', () => {
  it('counts every play the filters match, not only the page drawn', async () => {
    history({});

    expect(await screen.findByText('120 matching')).toBeTruthy();
    expect(screen.getByText('Every session this server has played.')).toBeTruthy();
  });

  it('names the title it is pinned to in place of the screen', async () => {
    history({ item: 'dune' });

    expect(await screen.findAllByText('Dune')).not.toHaveLength(0);
    expect(screen.queryByText('Every session this server has played.')).toBeNull();
  });

  it('turns to the next page from the pager', async () => {
    const onSearchChange = history({});

    fireEvent.click(await screen.findByLabelText('Page 2'));

    expect(onSearchChange).toHaveBeenCalledWith({ page: 2 });
  });

  it('turns away an account that cannot see who watched what', () => {
    history({}, ['reports.manage']);

    expect(screen.queryByText('Watch history')).toBeNull();
  });
});
