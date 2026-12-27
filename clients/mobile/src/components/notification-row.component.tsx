import { NotificationRow as Line } from '@kromatv/admin';
import type { Notification } from '@kromatv/client/notifications';
import { notificationWords } from '@kromatv/core';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { radius } from '#mobile/lib/theme';
import { HoldMenu } from './hold-menu/hold-menu.component';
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
      <HoldMenu name={notificationWords(row).news} entries={entries} corner={radius.md}>
        {(hold) => (
          <Line
            row={row}
            src={artwork.resolve(row.imageUrl, 128)}
            elapsed={(at) => timeSince(t, at)}
            archived={archived}
            hold={hold}
            onOpen={open}
            onPlay={play}
            onAnswer={answer}
          />
        )}
      </HoldMenu>
    </SwipeRow>
  );
}
