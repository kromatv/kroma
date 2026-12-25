import { NotificationRow as Line } from '@kromatv/admin';
import type { Notification } from '@kromatv/client/notifications';
import { notificationWords } from '@kromatv/core';
import { IconButton, Row } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { radius } from '#mobile/lib/theme';
import { HoldMenu } from './hold-menu/hold-menu.component';
import type { HoldEntry } from './hold-menu/hold-menu-props';
import { useNotificationActions } from './notification-actions.hook';
import { SwipeRow } from './swipe-row.component';
import { timeSince } from './time-since';

interface NotificationRowProps {
  row: Notification;
  canArchive: boolean;
  archived: boolean;
  onError: (message: string | null) => void;
}

function SwipedActions({
  entries,
  close,
}: Readonly<{ entries: readonly HoldEntry[]; close: () => void }>) {
  return (
    <Row align="center" gap={8} px={12}>
      {entries.map((entry) => (
        <IconButton
          key={entry.key}
          icon={entry.icon}
          label={entry.label}
          diameter={44}
          variant={entry.key === 'delete' ? 'danger' : 'glass'}
          onPress={() => {
            close();
            entry.onSelect();
          }}
        />
      ))}
    </Row>
  );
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
