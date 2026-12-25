import { type LinkFor, NotificationRow } from '@kromatv/admin';
import type { Notification } from '@kromatv/client/notifications';
import { type NotifiedTitle, notificationLink, sizedImageUrl } from '@kromatv/core';
import { useFormat } from '@kromatv/ui';
import type { ReactElement } from 'react';
import { ReadToggle, RestoreButton } from '#web/features/notifications/row-control.component';
import { useReadState } from '#web/features/notifications/use-notifications.hook';
import { usePlayNotified } from '#web/features/notifications/use-play-notified.hook';
import { usePress } from '#web/features/notifications/use-press.hook';
import { imageUrl } from '#web/shared/lib/connection/api';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

interface NotificationEntryProps {
  one: Notification;
  archived?: boolean;
  onNavigate: () => void;
}

function useEntry({ one, onNavigate }: Readonly<NotificationEntryProps>) {
  const press = usePress();
  const play = usePlayNotified();
  const { markRead } = useReadState();
  const read = () => markRead(one.id);
  const leave = (then: () => void) => () => {
    onNavigate();
    then();
  };
  const onPlay = (title: NotifiedTitle) => {
    read();
    onNavigate();
    void play(title);
  };
  const onAnswer = async (action: string) => {
    await press({ id: one.id, action });
  };
  return { leave, actions: { onOpen: read, onPlay, onAnswer } };
}

/** One line of the drawer: the notification, which opens what it is about, and
 *  at its end the one other thing to do with it. */
export function NotificationEntry(props: Readonly<NotificationEntryProps>) {
  const { one, archived = false } = props;
  const fmt = useFormat();
  const { leave, actions } = useEntry(props);
  const href = notificationLink(one);
  const link: LinkFor = (to, onFollow) => <RouteLink to={to} onClick={leave(onFollow)} />;
  const opener = (card: ReactElement) => (
    <RouteLink to={href} onClick={leave(actions.onOpen)}>
      {card}
    </RouteLink>
  );
  return (
    <NotificationRow
      row={one}
      src={sizedImageUrl(imageUrl(one.imageUrl), 96)}
      elapsed={fmt.elapsed}
      archived={archived}
      opener={href ? opener : undefined}
      link={link}
      control={archived ? <RestoreButton one={one} /> : <ReadToggle one={one} />}
      {...actions}
    />
  );
}
