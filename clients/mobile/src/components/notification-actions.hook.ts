import { apiErrorText } from '@kromatv/client';
import type { Notification } from '@kromatv/client/notifications';
import type { NotifiedTitle } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { usePathFollower } from '#mobile/lib/modules/router-stand-in';
import { notificationPath, useRefreshNotifications } from '#mobile/lib/notifications';
import { usePlay } from '#mobile/lib/play.hook';
import { usePlayShow } from '#mobile/lib/play-show.hook';
import { useClient } from '#mobile/lib/session';
import type { HoldEntry } from './hold-menu/hold-menu-props';

interface NotificationTarget {
  row: Notification;
  canArchive: boolean;
  archived: boolean;
  onError: (message: string | null) => void;
}

const CHOICES = {
  read: { icon: 'mail-opened', symbol: 'envelope.open', label: 'notifications.markRead' },
  unread: { icon: 'mail', symbol: 'envelope.badge', label: 'notifications.markUnread' },
  archive: { icon: 'archive', symbol: 'archivebox', label: 'notifications.archive' },
  restore: { icon: 'restore', symbol: 'tray.and.arrow.down', label: 'notifications.unarchive' },
  delete: { icon: 'trash', symbol: 'trash', label: 'common.delete' },
} as const satisfies Record<string, { icon: IconName; symbol: string; label: MessageKey }>;

type Choice = keyof typeof CHOICES;

function putAway({ archived, canArchive }: NotificationTarget): Choice {
  if (archived) {
    return 'restore';
  }
  return canArchive ? 'archive' : 'delete';
}

type Ask = (request: () => Promise<unknown>) => Promise<void>;

function useAsk(onError: NotificationTarget['onError']): Ask {
  const t = useT();
  const refresh = useRefreshNotifications();
  return async (request) => {
    onError(null);
    try {
      await request();
    } catch (error) {
      onError(apiErrorText(error, t('error.serverBody')));
    } finally {
      refresh();
    }
  };
}

function useEntries(target: NotificationTarget, ask: Ask): HoldEntry[] {
  const t = useT();
  const { notifications } = useClient();
  const { id, read } = target.row;
  const requests: Record<Choice, () => Promise<unknown>> = {
    read: () => notifications.markRead([id]),
    unread: () => notifications.markUnread([id]),
    archive: () => notifications.archive([id]),
    restore: () => notifications.unarchive([id]),
    delete: () => notifications.delete(id),
  };
  const choices: Choice[] = [read ? 'unread' : 'read', putAway(target)];
  return choices.map((key) => {
    const { icon, symbol, label } = CHOICES[key];
    return { key, icon, symbol, label: t(label), onSelect: () => void ask(requests[key]) };
  });
}

function usePlayNotified(follow: (path: string) => void) {
  const { play } = usePlay();
  const playShow = usePlayShow();
  return async ({ kind, id }: NotifiedTitle) => {
    if (kind === 'movie') {
      return play(id);
    }
    return (await playShow(id)) ? undefined : follow(`/shows/${id}`);
  };
}

function useAnswer(id: Notification['id'], ask: Ask, follow: (path: string) => void) {
  const { notifications } = useClient();
  return (action: string) =>
    ask(async () => {
      const { href } = await notifications.press(id, action);
      if (href) {
        follow(href);
      }
    });
}

/** What a reader does with a notification: `open` reads it and goes where it
 *  leads, `play` reads it and plays the title it announces, `answer` presses one
 *  of its buttons on the server, and `entries` are the rest, for its menu and
 *  its swipe. */
export function useNotificationActions(target: NotificationTarget) {
  const { row, onError } = target;
  const { notifications } = useClient();
  const follow = usePathFollower();
  const playNotified = usePlayNotified(follow);
  const ask = useAsk(onError);
  const entries = useEntries(target, ask);
  const answer = useAnswer(row.id, ask, follow);
  const read = () => {
    if (!row.read) {
      void ask(() => notifications.markRead([row.id]));
    }
  };
  const open = () => {
    read();
    const path = notificationPath(row);
    if (path) {
      follow(path);
    }
  };
  const play = (title: NotifiedTitle) => {
    read();
    void playNotified(title);
  };
  return { entries, open, play, answer };
}
