import type { Notification } from '@kromatv/client/notifications';
import { type NotificationOffer, type NotifiedTitle, notificationOffer } from '@kromatv/core';
import { Box, IconButton, ListRow, type MenuHold, Row, styles } from '@kromatv/ui/kit';
import type { ReactElement, ReactNode } from 'react';
import { type LinkFor, NotificationButtons } from './notification-buttons.component';
import { NotificationCard } from './notification-card.component';
import { type Elapsed, useNotificationWords } from './notification-words.hook';

interface NotificationRowProps extends MenuHold {
  row: Notification;
  src: string | null;
  elapsed: Elapsed;
  /** An archived row has no button left but its `control`. */
  archived?: boolean;
  /** Draws the row's card inside an anchor, where opening it is a link. */
  opener?: (card: ReactElement) => ReactElement;
  /** Draws a link button's anchor, as {@link NotificationButtons} takes it. */
  link?: LinkFor;
  /** The one other thing to do with the row, laid at its end. */
  control?: ReactNode;
  onOpen: () => void;
  onPlay: (title: NotifiedTitle) => void;
  onAnswer: (action: string) => Promise<void>;
}

const NOTHING: NotificationOffer = { plays: null, buttons: [] };

type Words = ReturnType<typeof useNotificationWords>;

interface OpenRowProps
  extends MenuHold, Pick<NotificationRowProps, 'row' | 'src' | 'opener' | 'onOpen'> {
  words: Words;
  room: keyof typeof ROOM;
}

function NewsCard({ row, src, words }: Readonly<Pick<OpenRowProps, 'row' | 'src' | 'words'>>) {
  const { spoken: _spoken, ...lines } = words;
  return (
    <NotificationCard
      event={row.event}
      src={src}
      unread={!row.read}
      newsTone={row.read ? 'textMuted' : 'text'}
      {...lines}
    />
  );
}

function OpenRow({ row, src, opener, onOpen, words, room, ...hold }: Readonly<OpenRowProps>) {
  const card = <NewsCard row={row} src={src} words={words} />;
  return (
    <ListRow.Root
      label={words.spoken}
      chevron={false}
      asChild={opener !== undefined}
      style={ROOM[room]}
      onPress={onOpen}
      {...hold}
    >
      {opener ? opener(card) : card}
    </ListRow.Root>
  );
}

function PlayButton({
  plays,
  news,
  onPlay,
}: Readonly<{
  plays: NonNullable<NotificationOffer['plays']>;
  news: string;
  onPlay: NotificationRowProps['onPlay'];
}>) {
  return (
    <IconButton
      icon="player-play-filled"
      diameter={36}
      label={`${plays.label} · ${news}`}
      onPress={() => onPlay(plays.title)}
    />
  );
}

/** One notification of an inbox: a press opens what it is about, the button at
 *  its end plays the title it announces, and the answers it waits for stand
 *  under its words. They are siblings, so none takes another's press. */
export function NotificationRow(props: Readonly<NotificationRowProps>) {
  const { row, archived = false, control, link, elapsed, onPlay, onAnswer, ...open } = props;
  const words = useNotificationWords(row, elapsed);
  const { plays, buttons } = archived ? NOTHING : notificationOffer(row);
  const ends = Number(plays !== null) + Number(control !== undefined);
  return (
    <Box>
      <Box>
        <OpenRow row={row} words={words} room={ROOMS[ends] ?? 'bare'} {...open} />
        <Row style={s.end}>
          {plays ? <PlayButton plays={plays} news={words.news} onPlay={onPlay} /> : null}
          {control}
        </Row>
      </Box>
      <NotificationButtons actions={buttons} link={link} onPress={onAnswer} />
    </Box>
  );
}

const ROOMS = ['bare', 'one', 'two'] as const;

const ROOM = styles({
  bare: { ps: 8, pe: 16, py: 12 },
  one: { ps: 8, pe: 60, py: 12 },
  two: { ps: 8, pe: 96, py: 12 },
});

const s = styles({
  end: { absolute: true, end: 12, top: 0, bottom: 0, align: 'center', gap: 4 },
});
