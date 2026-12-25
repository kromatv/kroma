import { useInboxCount, useMarkInboxSeen } from '@kromatv/app';
import { useT } from '@kromatv/ui';
import { Box, Drawer, Icon, IconButton, styles, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { PanelBody } from '#web/features/notifications/panel-body.component';
import { PanelHeader } from '#web/features/notifications/panel-header.component';
import type { NotificationFilter } from '#web/features/notifications/read-state';
import { usePanelState } from '#web/features/notifications/use-notifications.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** Bell + badge + drawer. Mounted in the sidebar (desktop) and topbar (mobile). */
export function NotificationBell() {
  const markSeen = useMarkInboxSeen(useWebRuntime().client);
  const { open, show, hide, everOpened } = usePanelState();
  return (
    <>
      <Bell
        open={open}
        onPress={() => {
          show();
          markSeen();
        }}
      />
      <Panel
        open={open}
        everOpened={everOpened}
        onClose={() => {
          hide();
          markSeen();
        }}
      />
    </>
  );
}

function Bell({ open, onPress }: Readonly<{ open: boolean; onPress: () => void }>) {
  const t = useT();
  const unseen = useInboxCount(useWebRuntime().client, 'unseen');
  return (
    <IconButton
      variant={open ? 'glass' : 'ghost'}
      diameter={40}
      radius="md"
      label={unseen > 0 ? t('notifications.titleNew', { count: unseen }) : t('notifications.title')}
      expanded={open}
      onPress={onPress}
    >
      <Icon name="bell" size={20} />
      {unseen > 0 ? <UnseenBadge text={unseen > 9 ? '9+' : String(unseen)} /> : null}
    </IconButton>
  );
}

function UnseenBadge({ text }: Readonly<{ text: string }>) {
  return (
    <Box
      absolute
      top={-2}
      end={-2}
      minW={18}
      h={18}
      px={4}
      center
      radius="pill"
      bg="accent"
      border="bg"
      borderWidth={2}
    >
      <Text variant="overline" color="accentInk">
        {text}
      </Text>
    </Box>
  );
}

function Panel({
  open,
  everOpened,
  onClose,
}: Readonly<{ open: boolean; everOpened: boolean; onClose: () => void }>) {
  const t = useT();
  const [filter, setFilter] = useState<NotificationFilter>('all');
  return (
    <Drawer.Root
      open={open}
      onClose={onClose}
      title={t('notifications.title')}
      width="sm"
      fullBelow={640}
      pad={16}
      panelStyle={s.panelFill}
    >
      <Drawer.Header style={s.headerBand}>
        <PanelHeader filter={filter} onFilterChange={setFilter} />
      </Drawer.Header>
      <Drawer.Panel>
        {everOpened ? <PanelBody filter={filter} onNavigate={onClose} /> : null}
      </Drawer.Panel>
    </Drawer.Root>
  );
}

// `env()` has no React Native spelling.
const s = styles({
  panelFill: { bg: 'bg' },
  headerBand: { px: 16, paddingTop: 'max(1.15rem, env(safe-area-inset-top))', pb: 12 },
});
