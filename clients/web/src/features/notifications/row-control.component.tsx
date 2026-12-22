import type { Notification } from '@kromatv/client/notifications';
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
      active={!one.read}
      label={`${verb} · ${one.title}`}
      onPress={() => (one.read ? markUnread(one.id) : markRead(one.id))}
    >
      <Icon
        name={one.read ? 'circle' : 'circle-filled'}
        size={13}
        color={one.read ? 'textDim' : 'accentText'}
      />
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
      label={`${t('notifications.unarchive')} · ${one.title}`}
      onPress={() => void unarchive(one.id)}
    >
      <Icon name="restore" size={16} color="textDim" />
    </IconButton>
  );
}
