import type { KNOWN_NOTIFICATION_EVENTS, NotificationEvent } from '@kromatv/client/notifications';
import {
  Box,
  type ColorToken,
  Icon,
  type IconName,
  Img,
  Row,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const sDefinition = styles({
  tile: { width: 48, height: 48, me: 12 },
});

interface EventMeta {
  icon: IconName;
  fg: ColorToken;
}

const EVENT_META: Record<(typeof KNOWN_NOTIFICATION_EVENTS)[number], EventMeta> = {
  'request.submitted': { icon: 'inbox', fg: 'accent' },
  'request.approved': { icon: 'circle-check', fg: 'success' },
  'request.denied': { icon: 'circle-x', fg: 'dangerHover' },
  'request.available': { icon: 'sparkles', fg: 'accent' },
  'media.added': { icon: 'player-play-filled', fg: 'info' },
  'media.episode': { icon: 'device-tv', fg: 'info' },
  'together.invited': { icon: 'users-group', fg: 'accent' },
  'report.submitted': { icon: 'flag-3', fg: 'hdr' },
  'report.resolved': { icon: 'circle-check', fg: 'success' },
  'report.dismissed': { icon: 'circle-minus', fg: 'textMuted' },
  'download.imported': { icon: 'download', fg: 'h265' },
  'download.failed': { icon: 'alert-triangle', fg: 'dangerHover' },
  'download.ready': { icon: 'download', fg: 'accent' },
  'system.job.failed': { icon: 'server-bolt', fg: 'dangerHover' },
  'system.disk.low': { icon: 'database', fg: 'accent' },
  'system.join.requested': { icon: 'user-plus', fg: 'accent' },
  'system.test': { icon: 'bell-ringing', fg: 'accent' },
  custom: { icon: 'sparkles', fg: 'textMuted' },
};

const META_BY_EVENT: ReadonlyMap<string, EventMeta> = new Map(Object.entries(EVENT_META));
const FALLBACK_META: EventMeta = { icon: 'bell', fg: 'textMuted' };

function NotificationTile({
  event,
  src,
}: Readonly<{ event: NotificationEvent; src?: string | null }>) {
  const s = useStyles(sDefinition);
  if (src) {
    return <Img src={src} alt="" radius="sm" style={s.tile} />;
  }
  const meta = META_BY_EVENT.get(event) ?? FALLBACK_META;
  return (
    <Box w={48} h={48} shrink={0} me={12} center radius="sm" bg="white/6">
      <Icon name={meta.icon} size={20} thickness={1.8} color={meta.fg} />
    </Box>
  );
}

interface NotificationCardProps {
  event: NotificationEvent;
  src: string | null;
  unread: boolean;
  title: ReactNode;
  /** Quietens the title for a row already read, or for a composer preview with
   *  nothing typed into it yet. */
  titleTone?: ColorToken;
  body: ReactNode;
  bodyTone?: ColorToken;
  /** Says how many times this one arrived, for a row standing in for a run of
   *  repeats. Nothing is drawn without it, which is the ordinary row. */
  repeat?: ReactNode;
  /** A third line under the body: the span a run of repeats covers. Same rule
   *  as `repeat`, and the two travel together. */
  meta?: ReactNode;
  time: ReactNode;
}

type CardText = Pick<
  NotificationCardProps,
  'title' | 'titleTone' | 'body' | 'bodyTone' | 'repeat' | 'meta' | 'time'
>;

function CardText({ title, titleTone, body, bodyTone, repeat, meta, time }: Readonly<CardText>) {
  return (
    <Box minW={0} flex={1}>
      <Row align="flex-start" gap={8}>
        <Text variant="label" color={titleTone} lines={2} minW={0} flex={1}>
          {title}
        </Text>
        {repeat}
        <Text variant="meta" color="textDim" shrink={0} pt={3}>
          {time}
        </Text>
      </Row>
      <Text variant="meta" color={bodyTone} lines={2} mt={2}>
        {body}
      </Text>
      {meta}
    </Box>
  );
}

/** What one notification looks like wherever it is shown: the drawer's rows
 *  and the console composer's preview are the same card, so what an author
 *  sees before sending is what recipients get. The shell around it, padding
 *  included, is the caller's. */
export function NotificationCard({
  event,
  src,
  unread,
  titleTone = 'text',
  bodyTone = 'textMuted',
  ...text
}: Readonly<NotificationCardProps>) {
  return (
    <Row align="flex-start" flex={1} minW={0}>
      <Row w={6} h={48} shrink={0} me={8}>
        {unread ? <Box w={3} h={30} radius="pill" bg="accent" /> : null}
      </Row>
      <NotificationTile event={event} src={src} />
      <CardText titleTone={titleTone} bodyTone={bodyTone} {...text} />
    </Row>
  );
}
