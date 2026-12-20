// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { Notification } from '@kromatv/client/notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({ press: vi.fn(), follow: vi.fn() }));

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/modules/router-stand-in', () => ({ usePathFollower: () => seen.follow }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    notifications: { press: seen.press },
    query: { notifications: { list: () => ({ queryKey: ['inbox'] }) } },
  }),
}));

const { NotificationRowButtons } = await import('./notification-row-buttons.component');

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const ROW = Notification.parse({
  id: 'n1',
  category: 'media',
  event: 'tv.kroma.together/room.invite',
  title: 'Ana invites you',
  body: 'Dune',
  read: false,
  createdAt: 1,
  actions: [
    { id: 'join', label: 'Join', kind: 'link', href: '/together/r1', style: 'primary' },
    { id: 'later', label: 'Not now', kind: 'api', href: '/api/together/rooms/r1/decline' },
  ],
});

function buttons(row = ROW, shelf: 'inbox' | 'archive' = 'inbox') {
  const onError = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NotificationRowButtons row={row} archived={shelf === 'archive'} onError={onError} />
    </QueryClientProvider>,
  );
  return onError;
}

it('draws the row buttons in the order the server sent them', () => {
  buttons();

  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Join', 'Not now']);
});

it('draws nothing for a settled row', () => {
  buttons({ ...ROW, actions: [] });

  expect(screen.queryAllByRole('button')).toEqual([]);
});

it('presses the button on the server and stays put when it ran', async () => {
  seen.press.mockResolvedValue({ href: undefined, unread: 0, unseen: 0 });
  buttons();

  fireEvent.click(screen.getByRole('button', { name: 'Not now' }));

  await waitFor(() => expect(seen.press).toHaveBeenCalledWith(ROW.id, 'later'));
  expect(seen.follow).not.toHaveBeenCalled();
});

it('opens where a link button answered', async () => {
  seen.press.mockResolvedValue({ href: '/together/r1', unread: 0, unseen: 0 });
  buttons();

  fireEvent.click(screen.getByRole('button', { name: 'Join' }));

  await waitFor(() => expect(seen.follow).toHaveBeenCalledWith('/together/r1'));
});

it('says why the server refused the press', async () => {
  seen.press.mockRejectedValue(new KromaApiError(409, 'refused', { error: 'The room ended.' }));
  const onError = buttons();

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
  });

  await waitFor(() => expect(onError).toHaveBeenLastCalledWith('The room ended.'));
});

it('draws nothing for an archived row', () => {
  buttons(ROW, 'archive');

  expect(screen.queryAllByRole('button')).toEqual([]);
});
