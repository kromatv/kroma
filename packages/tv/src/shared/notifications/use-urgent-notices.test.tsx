// @vitest-environment jsdom
import { ServerEvent } from '@kromatv/client/events';
import { Notification } from '@kromatv/client/notifications';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createEventTap } from '#tv/shared/events/event-tap';
import { useUrgentNoticeFeed, useUrgentNotices } from './use-urgent-notices.hook';

const INVITE = Notification.parse({
  id: 'n1',
  category: 'media',
  event: 'tv.kroma.together/room.invite',
  title: 'Ana invites you',
  body: 'Dune',
  read: false,
  createdAt: 1,
  interruption: 'time_sensitive',
  actions: [{ id: 'join', label: 'Join', kind: 'link', href: '/movies/ab12', style: 'primary' }],
});

const ARRIVED = ServerEvent.parse({ type: 'notification.created', id: 'n1', unread: 1 });

function signedIn() {
  const list = vi.fn(async () => ({
    notifications: [INVITE],
    canArchive: true,
    unread: 1,
    unseen: 1,
  }));
  const press = vi.fn(async () => ({ href: '/movies/ab12', unread: 0, unseen: 0 }));
  return { client: fakeClient({ notifications: { list, press } }), list, press };
}

describe('the urgent notices a television keeps', () => {
  it('are none outside an app root', () => {
    const { result } = renderHook(() => useUrgentNotices());

    expect(result.current).toBeNull();
  });

  it('hear nothing before a server is signed in to', async () => {
    const tap = createEventTap();
    const { result } = renderHook(() => useUrgentNoticeFeed(tap, null, vi.fn()));

    await act(async () => tap.heard(ARRIVED));

    expect(result.current.current()).toBeNull();
  });

  it('read the inbox of the server signed in to, press there and open the answer', async () => {
    const tap = createEventTap();
    const { client, press } = signedIn();
    const open = vi.fn();
    const { result } = renderHook(() => useUrgentNoticeFeed(tap, client, open));

    await act(async () => {
      tap.heard(ARRIVED);
      await new Promise((settle) => setTimeout(settle, 0));
    });
    const shown = result.current.current()?.title;
    await act(() => result.current.press('join'));

    expect(shown).toBe('Ana invites you');
    expect(press).toHaveBeenCalledWith('n1', 'join');
    expect(open).toHaveBeenCalledWith({ type: 'movie', id: 'ab12' });
  });
});
