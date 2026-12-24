// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import type { AdminUser } from '@kromatv/client/admin';
import { LibraryId } from '@kromatv/client/media';
import { windowWidth } from '@kromatv/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { HistoryFilters } from '#admin/features/history/history-filters.component';
import type { HistorySearch } from '#admin/features/history/history-query';

const LIBRARIES = [
  { id: LibraryId.parse('nas-films'), name: 'Films' },
  { id: LibraryId.parse('nas-series'), name: 'Séries' },
];

const USERS: AdminUser[] = [
  {
    id: UserId.parse('u1'),
    email: 'max@kroma.tv',
    username: 'maxime',
    permissions: [],
    libraries: null,
    role: 'admin.roleOwner',
    createdAt: '2026-01-01',
    online: true,
    emailVerified: false,
    hasPin: false,
    resetRequested: false,
    kids: false,
  },
];

function mount(search: HistorySearch, pinnedTitle: string | null = null) {
  const onSearchChange = vi.fn();
  render(
    <ConsoleStage>
      <HistoryFilters
        search={search}
        libraries={LIBRARIES}
        users={USERS}
        pinnedTitle={pinnedTitle}
        onSearchChange={onSearchChange}
      />
    </ConsoleStage>,
  );
  return onSearchChange;
}

describe("the watch history's filters", () => {
  beforeEach(() => {
    windowWidth(1200);
  });

  afterEach(() => {
    windowWidth(0);
  });

  it('says it is showing every library before one is picked', () => {
    mount({});

    expect(screen.getByText('All libraries')).toBeTruthy();
  });

  it('says it is showing every member before one is picked', () => {
    mount({});

    expect(screen.getByText('Every member')).toBeTruthy();
  });

  it('names the library the address arrived with', () => {
    mount({ library: LibraryId.parse('nas-series') });

    expect(screen.getByText('Séries')).toBeTruthy();
  });

  it('names the account the address arrived with', () => {
    mount({ user: UserId.parse('u1') });

    expect(screen.getByText('maxime')).toBeTruthy();
  });

  it('names the title the screen is pinned to, so the short table has a reason', () => {
    mount({ item: 'hotd' }, 'House of the Dragon');

    expect(screen.getByText('House of the Dragon')).toBeTruthy();
  });

  it('names the filter rather than the raw id for a title nobody has played', () => {
    mount({ item: '7490cee4b06f25f6' }, null);

    expect(screen.getByText('Title')).toBeTruthy();
  });

  it('offers no title filter on a screen no title has narrowed', () => {
    mount({});

    expect(screen.queryByText('Title')).toBeNull();
  });

  it('drops the title in one press and leaves the other filters as they were', () => {
    const asked = mount(
      {
        item: 'hotd',
        library: LibraryId.parse('nas-series'),
        user: UserId.parse('u1'),
        range: '7d',
        page: 4,
      },
      'House of the Dragon',
    );

    fireEvent.click(screen.getByText('House of the Dragon'));

    expect(asked).toHaveBeenCalledWith({
      item: undefined,
      library: 'nas-series',
      user: 'u1',
      range: '7d',
      page: 1,
    });
  });
});

describe("the watch history's filters on a phone", () => {
  afterEach(() => {
    windowWidth(0);
  });

  it('fold into one button that counts the filters in use', () => {
    windowWidth(390);

    mount({ library: LibraryId.parse('nas-series'), user: UserId.parse('u1') });

    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Filters' }).textContent).toContain('2');
  });

  it('open in a sheet where each one fills its line', async () => {
    windowWidth(390);
    mount({});

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));

    const boxes = await screen.findAllByRole('combobox');
    expect(boxes.map((one) => getComputedStyle(one).flexGrow)).toEqual(['1', '1', '1', '1']);
  });

  it('order the plays from the sheet, where a list has no column to press', async () => {
    windowWidth(390);
    const asked = mount({ page: 3 });
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));

    fireEvent.click(await screen.findByRole('combobox', { name: /Sort by/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Title' }));

    expect(asked).toHaveBeenCalledWith({ sort: 'title', dir: 'asc', page: 1 });
  });

  it('go back to every play from the sheet in one press', async () => {
    windowWidth(390);
    const asked = mount({ item: 'hotd', range: '7d', page: 3 }, 'House of the Dragon');

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reset' }));

    expect(asked).toHaveBeenCalledWith({
      item: undefined,
      library: undefined,
      user: undefined,
      range: undefined,
      page: 1,
    });
  });

  it('keep their own width at desk width', () => {
    windowWidth(1200);

    mount({});

    const grows = screen.getAllByRole('combobox').map((one) => getComputedStyle(one).flexGrow);
    expect(grows).not.toContain('1');
  });
});
