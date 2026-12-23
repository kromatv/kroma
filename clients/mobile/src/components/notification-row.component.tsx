import type { Notification } from '@kromatv/client/notifications';
import { notificationUpdatedAt } from '@kromatv/core';
import {
  Box,
  radius as cornerRadius,
  Icon,
  IconButton,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { FadeImage } from '#mobile/components/fade-image.component';
import { NotificationRowButtons } from '#mobile/components/notification-row-buttons.component';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';
import { useNotificationActions } from './notification-actions.hook';
import { eventGlyph } from './notification-glyph';
import { timeSince } from './time-since';

type RowPart = Readonly<{ row: Notification }>;

function RowPicture({ row }: RowPart) {
  const s = useStyles(sDefinition);
  const poster = useClient().media.artwork.resolve(row.imageUrl, 128);
  const glyph = eventGlyph(row.event);
  return poster ? (
    <FadeImage uri={poster} seed={row.id} radius={radius.md} style={s.tile} />
  ) : (
    <Box style={[s.tile, s.tilePlate]}>
      <Icon name={glyph.name} size={22} thickness={1.8} color={glyph.color} />
    </Box>
  );
}

function Resolution({ row: { resolvedBy } }: RowPart) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Text style={s.repeat}>
      {resolvedBy
        ? t('notifications.resolvedBy', { user: resolvedBy.name })
        : t('notifications.resolved')}
    </Text>
  );
}

function RowText({ row }: RowPart) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box style={s.body}>
      <Text lines={2} style={[s.title, row.read && s.titleRead]}>
        {row.title}
      </Text>
      <Text lines={3} style={s.text}>
        {row.body}
      </Text>
      <Box style={s.meta}>
        {row.read ? null : <Box style={s.dot} />}
        <Text style={s.time}>{timeSince(t, notificationUpdatedAt(row))}</Text>
        {row.count > 1 ? (
          <Text style={s.repeat}>{t('notifications.repeatCount', { count: row.count })}</Text>
        ) : null}
        {row.resolved ? <Resolution row={row} /> : null}
      </Box>
    </Box>
  );
}

/** One notification of the inbox or of its archive. A press opens it, a long
 * press or its dots show what else can be done with it. */
export function NotificationRow(
  props: Readonly<{
    row: Notification;
    canArchive: boolean;
    archived: boolean;
    onError: (message: string | null) => void;
  }>,
) {
  const { row, archived, onError } = props;
  const s = useStyles(sDefinition);
  const t = useT();
  const { busy, open, showMenu } = useNotificationActions(props);
  return (
    <Box style={[s.card, !row.read && s.cardUnread]}>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={open}
        onLongPress={showMenu}
        style={({ pressed }) => [s.row, pressed && s.rowPressed]}
      >
        <RowPicture row={row} />
        <RowText row={row} />
      </Pressable>
      <IconButton
        variant="ghost"
        diameter={36}
        disabled={busy}
        label={t('notifications.actions')}
        onPress={showMenu}
        style={s.more}
      >
        <Icon name="dots" size={19} color="textDim" />
      </IconButton>
      <NotificationRowButtons row={row} archived={archived} onError={onError} />
    </Box>
  );
}

const sDefinition = styles({
  card: {
    bg: 'surface1',
    radius: radius.lg,
    mb: spacing.sm,
    overflow: 'hidden',
    border: 'border',
  },
  cardUnread: { border: 'accent/25' },
  row: { row: true, align: 'flex-start', gap: 12, p: spacing.md, pe: 44 },
  rowPressed: { bg: 'surface2' },
  dot: { w: 6, h: 6, bg: 'accent', radius: cornerRadius.indicator },
  tile: { w: 48, h: 60, radius: radius.md, shrink: 0 },
  tilePlate: { center: true, bg: 'wash' },
  body: { flex: true, minW: 0 },
  title: { ...type.body, color: 'text', fontWeight: '700' },
  titleRead: { color: 'textMuted' },
  text: { ...type.caption, mt: 4, color: 'textMuted' },
  meta: { row: true, wrap: true, align: 'center', gap: 8, mt: spacing.sm },
  time: { ...type.small, color: 'textDim' },
  repeat: { ...type.small, color: 'accentText' },
  more: { absolute: true, top: 6, end: 4 },
});
