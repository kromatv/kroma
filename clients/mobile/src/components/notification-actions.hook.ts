import type { Notification } from '@kromatv/client/notifications';
import { useState } from 'react';
import { Alert, type AlertButton } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { usePathFollower } from '#mobile/lib/modules/router-stand-in';
import { notificationPath, useRefreshNotifications } from '#mobile/lib/notifications';
import { useClient } from '#mobile/lib/session';

interface Shelf {
  canArchive: boolean;
  archived: boolean;
}

interface NotificationTarget extends Shelf {
  row: Notification;
  onError: (message: string | null) => void;
}

function useChange(onError: NotificationTarget['onError']) {
  const t = useT();
  const refresh = useRefreshNotifications();
  const [busy, setBusy] = useState(false);
  const change = async (request: () => Promise<unknown>) => {
    setBusy(true);
    onError(null);
    try {
      await request();
    } catch {
      onError(t('error.serverBody'));
    } finally {
      refresh();
      setBusy(false);
    }
  };
  return { busy, change };
}

type Change = ReturnType<typeof useChange>['change'];

function useNotificationMenu(
  { row, canArchive, archived }: Omit<NotificationTarget, 'onError'>,
  change: Change,
) {
  const t = useT();
  const { notifications } = useClient();
  const entry = (text: string, request: () => Promise<unknown>): AlertButton => ({
    text,
    onPress: () => {
      void change(request);
    },
  });
  const reading = () =>
    row.read
      ? entry(t('notifications.markUnread'), () => notifications.markUnread([row.id]))
      : entry(t('notifications.markRead'), () => notifications.markRead([row.id]));
  const puttingAway = (): AlertButton => {
    if (archived) {
      return entry(t('notifications.unarchive'), () => notifications.unarchive([row.id]));
    }
    return canArchive
      ? entry(t('notifications.archive'), () => notifications.archive([row.id]))
      : { ...entry(t('common.delete'), () => notifications.delete(row.id)), style: 'destructive' };
  };
  return () => {
    const cancel: AlertButton = { text: t('common.cancel'), style: 'cancel' };
    Alert.alert(row.title, undefined, [reading(), puttingAway(), cancel]);
  };
}

/** What a press on a notification does: `open` reads it and goes where it
 * leads, `showMenu` offers the rest. `busy` while the server answers. */
export function useNotificationActions({ onError, ...target }: NotificationTarget) {
  const { row } = target;
  const { notifications } = useClient();
  const follow = usePathFollower();
  const { busy, change } = useChange(onError);
  const showMenu = useNotificationMenu(target, change);
  const open = () => {
    const path = notificationPath(row);
    if (!row.read) {
      void change(() => notifications.markRead([row.id]));
    }
    if (path) {
      follow(path);
    }
  };
  return { busy, open, showMenu };
}
