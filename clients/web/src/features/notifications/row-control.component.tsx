import type { Notification } from '@kromatv/client/notifications';
import { notificationWords } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Icon, IconButton } from '@kromatv/ui/kit';
import { useArchive } from '#web/features/notifications/use-archive.hook';
import { useReadState } from '#web/features/notifications/use-notifications.hook';

/** Moves a row between read and unread without opening it. */
export function ReadToggle({ one }: Readonly<{ one: Notification }>) {
  const t = useT();
  const { markRead, markUnread } = useReadState();
  const verb = t(one.read ? 'notifications.markUnread' : 'notifications.markRead');
  return (
    <IconButton
      variant="ghost"
      diameter={34}
      label={`${verb} · ${notificationWords(one).news}`}
      onPress={() => (one.read ? markUnread(one.id) : markRead(one.id))}
    >
      <Icon name={one.read ? 'mail' : 'mail-opened'} size={17} color="textDim" />
    </IconButton>
  );
}

/** Brings an archived row back to the inbox. */
export function RestoreButton({ one }: Readonly<{ one: Notification }>) {
  const t = useT();
  const { unarchive } = useArchive();
  return (
    <IconButton
      variant="ghost"
      diameter={34}
      label={`${t('notifications.unarchive')} · ${notificationWords(one).news}`}
      onPress={() => void unarchive(one.id)}
    >
      <Icon name="restore" size={16} color="textDim" />
    </IconButton>
  );
}
