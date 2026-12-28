import { NotificationRow as Line } from '@kromatv/admin';
import type { Notification } from '@kromatv/client/notifications';
import { notificationWords } from '@kromatv/core';
import { Menu } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import type { MoreEntry } from './more-actions.component';
import { useNotificationActions } from './notification-actions.hook';
import { SwipeRow } from './swipe-row.component';
import { SwipedActions } from './swiped-actions.component';
import { timeSince } from './time-since';

interface NotificationRowProps {
  row: Notification;
  canArchive: boolean;
  archived: boolean;
  onError: (message: string | null) => void;
}

const itemOf = (entry: MoreEntry) => (
  <Menu.Item
    key={entry.key}
    icon={entry.icon}
    tone={entry.key === 'delete' ? 'danger' : 'default'}
    onSelect={() => entry.onSelect()}
  >
    {entry.label}
  </Menu.Item>
);

/** One notification of the inbox or of its archive. A press opens it; a long
 *  press lists what else can be done with it, and a swipe is the short way to
 *  the same. */
export function NotificationRow(props: Readonly<NotificationRowProps>) {
  const { row, archived } = props;
  const t = useT();
  const { artwork } = useClient().media;
  const { entries, open, play, answer } = useNotificationActions(props);
  return (
    <SwipeRow renderActions={(close) => <SwipedActions entries={entries} close={close} />}>
      <Menu.Root label={notificationWords(row).news}>
        <Menu.Region asChild>
          <Line
            row={row}
            src={artwork.resolve(row.imageUrl, 128)}
            elapsed={(at) => timeSince(t, at)}
            archived={archived}
            onOpen={open}
            onPlay={play}
            onAnswer={answer}
          />
        </Menu.Region>
        {entries.map(itemOf)}
      </Menu.Root>
    </SwipeRow>
  );
}
