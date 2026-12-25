import type { KNOWN_NOTIFICATION_EVENTS, NotificationEvent } from '@kromatv/client/notifications';
import { Box, type ColorToken, Icon, type IconName, Img, Row, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

interface EventMeta {
  icon: IconName;
  fg: ColorToken;
}

const EVENT_META: Record<(typeof KNOWN_NOTIFICATION_EVENTS)[number], EventMeta> = {
  'request.submitted': { icon: 'inbox', fg: 'accentText' },
  'request.approved': { icon: 'circle-check', fg: 'success' },
  'request.denied': { icon: 'circle-x', fg: 'dangerHover' },
  'request.available': { icon: 'sparkles', fg: 'accentText' },
  'media.added': { icon: 'player-play-filled', fg: 'info' },
  'media.episode': { icon: 'device-tv', fg: 'info' },
  'together.invited': { icon: 'users-group', fg: 'accentText' },
  'report.submitted': { icon: 'flag-3', fg: 'hdr' },
  'report.resolved': { icon: 'circle-check', fg: 'success' },
  'report.dismissed': { icon: 'circle-minus', fg: 'textMuted' },
  'download.imported': { icon: 'download', fg: 'h265' },
  'download.failed': { icon: 'alert-triangle', fg: 'dangerHover' },
  'download.ready': { icon: 'download', fg: 'accentText' },
  'system.job.failed': { icon: 'server-bolt', fg: 'dangerHover' },
  'system.disk.low': { icon: 'database', fg: 'accentText' },
  'system.join.requested': { icon: 'user-plus', fg: 'accentText' },
  'system.test': { icon: 'bell-ringing', fg: 'accentText' },
  custom: { icon: 'sparkles', fg: 'textMuted' },
};

const META_BY_EVENT: ReadonlyMap<string, EventMeta> = new Map(Object.entries(EVENT_META));
const FALLBACK_META: EventMeta = { icon: 'bell', fg: 'textMuted' };

type PictureProps = Readonly<{ event: NotificationEvent; src?: string | null }>;

function Picture({ event, src }: PictureProps) {
  if (src) {
    return <Img src={src} alt="" radius="sm" style={s.poster} />;
  }
  const meta = META_BY_EVENT.get(event) ?? FALLBACK_META;
  return (
    <Box style={s.glyph}>
      <Icon name={meta.icon} size={20} thickness={1.8} color={meta.fg} />
    </Box>
  );
}

interface NotificationCardProps {
  event: NotificationEvent;
  src: string | null;
  unread: boolean;
  /** The strongest line: what this notification says that no other does. */
  news: ReactNode;
  /** Quietens the news for a row already read, or for a composer preview with
   *  nothing typed into it yet. */
  newsTone?: ColorToken;
  detail?: ReactNode;
  detailTone?: ColorToken;
  /** The quiet line under them: the kind of news and when it came. */
  about: ReactNode;
  /** One more quiet line, for who settled it or how long it repeated. */
  note?: ReactNode;
}

type Lines = Omit<NotificationCardProps, 'event' | 'src' | 'unread'>;

function Words({ news, newsTone, detail, detailTone, about, note }: Readonly<Lines>) {
  return (
    <Box minW={0} flex={1} gap={2}>
      <Text variant="label" color={newsTone} lines={2}>
        {news}
      </Text>
      {detail ? (
        <Text variant="meta" color={detailTone} lines={3}>
          {detail}
        </Text>
      ) : null}
      <Text variant="meta" color="textDim" lines={2}>
        {about}
      </Text>
      {note ? (
        <Text variant="meta" color="textDim" lines={2}>
          {note}
        </Text>
      ) : null}
    </Box>
  );
}

/** What one notification looks like wherever it is shown: the inbox of the
 *  phone, the drawer of the web client and the console composer's preview are
 *  the same card, so what an author sees before sending is what recipients
 *  get. The shell around it, padding included, is the caller's. */
export function NotificationCard({
  event,
  src,
  unread,
  newsTone = 'text',
  detailTone = 'textMuted',
  ...lines
}: Readonly<NotificationCardProps>) {
  return (
    <Row align={lines.detail ? 'flex-start' : 'center'} flex={1} minW={0}>
      <Box style={s.gutter}>{unread ? <Box style={s.dot} /> : null}</Box>
      <Picture event={event} src={src} />
      <Words newsTone={newsTone} detailTone={detailTone} {...lines} />
    </Row>
  );
}

const s = styles({
  gutter: { w: 16, h: 40, justify: 'center' },
  dot: { w: 8, h: 8, radius: 'pill', bg: 'accent' },
  poster: { w: 40, h: 60, me: 12, shrink: 0 },
  glyph: { w: 40, h: 40, me: 12, shrink: 0, center: true, radius: 'sm', bg: 'tint/6' },
});
