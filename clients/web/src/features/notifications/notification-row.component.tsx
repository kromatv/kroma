import type { Notification } from '@kromatv/client/notifications';
import { NotificationButtons, NotificationCard } from '@kromatv/admin';
import { notificationLink, notificationUpdatedAt, sizedImageUrl } from '@kromatv/core';
import { Badge, Box, classes, ListRow, styles, Text, useStyles } from '@kromatv/ui/kit';
import { ReadToggle, RestoreButton } from '#web/features/notifications/row-control.component';
import { useReadState } from '#web/features/notifications/use-notifications.hook';
import { usePress } from '#web/features/notifications/use-press.hook';
import { useRowText } from '#web/features/notifications/use-row-text.hook';
import { imageUrl } from '#web/shared/lib/connection/api';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

const TEXT_INSET = 82;

type RowProps = Readonly<{ one: Notification; onNavigate: () => void }>;

/** One line of the drawer: the notification, which opens what it is about, and
 * over its right end the one other thing to do with it. The two are siblings,
 * so neither takes the other's press, and the focus ring goes round the line. */
export function NotificationEntry({
  one,
  archived = false,
  onNavigate,
}: RowProps & Readonly<{ archived?: boolean }>) {
  return (
    <Box bg={one.read ? 'transparent' : 'accent/6'}>
      <Box>
        <OpenRow one={one} onNavigate={onNavigate} />
        <Box absolute end={6} top={0} bottom={0} justify="center">
          {archived ? <RestoreButton one={one} /> : <ReadToggle one={one} />}
        </Box>
      </Box>
      {archived ? null : <RowButtons one={one} onNavigate={onNavigate} />}
    </Box>
  );
}

function OpenRow({ one, onNavigate }: RowProps) {
  const s = useStyles(sDefinition);
  const { markRead } = useReadState();
  const { label, ...text } = useRowText(one);
  const href = notificationLink(one);
  const row = { size: 'sm', label, chevron: false, style: s.rowPad } as const;
  const card = <RowCard one={one} {...text} />;
  if (!href) {
    return (
      <ListRow.Root {...row} onPress={() => markRead(one.id)}>
        {card}
      </ListRow.Root>
    );
  }
  const follow = () => {
    markRead(one.id);
    onNavigate();
  };
  return (
    <ListRow.Root {...row} asChild>
      <RouteLink to={href} onClick={follow}>
        {card}
      </RouteLink>
    </ListRow.Root>
  );
}

type RowCardProps = Readonly<{ one: Notification } & Omit<ReturnType<typeof useRowText>, 'label'>>;

function RowCard({ one, repeat, meta, time }: RowCardProps) {
  const s = useStyles(sDefinition);
  const arrivedAt = new Date(notificationUpdatedAt(one)).toISOString();
  return (
    <NotificationCard
      event={one.event}
      src={sizedImageUrl(imageUrl(one.imageUrl), 96)}
      unread={!one.read}
      title={one.title}
      titleTone={one.read ? 'textMuted' : 'text'}
      body={one.body}
      repeat={repeat ? <Badge tone={one.read ? 'neutral' : 'warning'}>{repeat}</Badge> : null}
      meta={
        meta ? (
          <Text variant="meta" color="textDim" lines={1} mt={3}>
            {meta}
          </Text>
        ) : null
      }
      time={
        <time dateTime={arrivedAt} className={classes(s.tabular)}>
          {time}
        </time>
      }
    />
  );
}

function RowButtons({ one, onNavigate }: RowProps) {
  const press = usePress();
  const link = (href: string, onFollow: () => void) => (
    <RouteLink
      to={href}
      onClick={() => {
        onNavigate();
        onFollow();
      }}
    />
  );
  return (
    <NotificationButtons
      actions={one.actions}
      inset={TEXT_INSET}
      link={link}
      onPress={async (action) => {
        await press({ id: one.id, action });
      }}
    />
  );
}

// Room at the right for the toggle laid over the row, so a long title ellipses
// before it reaches the button rather than running under it.
const sDefinition = styles({
  rowPad: { ps: 8, pe: 46 },
  tabular: { fontVariantNumeric: 'tabular-nums' },
});
