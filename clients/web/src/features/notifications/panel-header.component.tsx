import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  classes,
  Drawer,
  Icon,
  IconButton,
  type IconName,
  Row,
  SegmentGroup,
  Spacer,
  Spinner,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { NotificationFilter } from '#web/features/notifications/read-state';
import { useArchive } from '#web/features/notifications/use-archive.hook';
import { useReadState, useUnreadCount } from '#web/features/notifications/use-notifications.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

type FilterProps = Readonly<{
  filter: NotificationFilter;
  onFilterChange: (next: NotificationFilter) => void;
}>;

/** The drawer's fixed half: what the panel is, what it is showing, and the
 * things that act on the whole of it. */
export function PanelHeader(filtering: FilterProps) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box gap={10}>
      <Row gap={8}>
        <h2 className={classes(s.heading)}>
          <Text variant="label">{t('notifications.title')}</Text>
        </h2>
        <Spacer />
        <Row gap={2}>
          <InboxActions />
          <Drawer.Close diameter={36} radius="sm" glyph={18} />
        </Row>
      </Row>
      <FilterChoice {...filtering} />
    </Box>
  );
}

function InboxActions() {
  const t = useT();
  const { userQueries } = useWebRuntime().queries;
  const unread = useUnreadCount();
  const { markAllRead } = useReadState();
  const { archiveRead } = useArchive();
  const { data: anyRead = false } = useQuery({
    ...userQueries.notifications(),
    select: (inbox) => inbox.notifications.some((one) => one.read),
  });
  return (
    <>
      <InboxAction
        label={t('notifications.archiveRead')}
        icon="archive"
        idle={!anyRead}
        run={archiveRead}
      />
      <InboxAction
        label={t('notifications.markAllRead')}
        icon="checks"
        idle={unread === 0}
        run={markAllRead}
      />
    </>
  );
}

type InboxActionProps = Readonly<{
  label: string;
  icon: IconName;
  idle: boolean;
  run: () => Promise<unknown>;
}>;

function InboxAction({ label, icon, idle, run }: InboxActionProps) {
  const s = useStyles(sDefinition);
  const [busy, setBusy] = useState(false);
  const off = idle || busy;
  const press = () => {
    setBusy(true);
    void run().finally(() => setBusy(false));
  };
  return (
    <IconButton
      variant="ghost"
      diameter={36}
      radius="sm"
      label={label}
      onPress={press}
      disabled={off}
      style={off ? s.off : undefined}
    >
      {busy ? <Spinner size={17} /> : <Icon name={icon} size={18} />}
    </IconButton>
  );
}

function FilterChoice({ filter, onFilterChange }: FilterProps) {
  const t = useT();
  const unread = useUnreadCount();
  const label = t('notifications.filterUnread');
  return (
    <SegmentGroup.Root<NotificationFilter>
      value={filter}
      onValueChange={onFilterChange}
      label={t('notifications.filter')}
      size="sm"
      stretch
    >
      <SegmentGroup.Item value="all">
        <SegmentGroup.Label>{t('notifications.filterAll')}</SegmentGroup.Label>
      </SegmentGroup.Item>
      <SegmentGroup.Item
        value="unread"
        label={unread > 0 ? t('notifications.filterUnreadCount', { count: unread }) : label}
      >
        <Row gap={6} align="center">
          <Text>{label}</Text>
          {unread > 0 ? <Badge tone="neutral">{unread}</Badge> : null}
        </Row>
      </SegmentGroup.Item>
      <SegmentGroup.Item value="archived">
        <SegmentGroup.Label>{t('notifications.filterArchived')}</SegmentGroup.Label>
      </SegmentGroup.Item>
    </SegmentGroup.Root>
  );
}

const sDefinition = styles({ heading: { m: 0 }, off: { opacity: 0.3 } });
