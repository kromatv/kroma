import { useFormat, useT } from '@kromatv/ui';
import {
  Box,
  Icon,
  Logo,
  Row,
  Sidebar,
  styles,
  Text,
  useSidebar,
  useStyles,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { PillDot } from '#web/features/admin/pill.component';
import { useAdmin } from '#web/features/admin/shell-context';
import { AdminSidebarNav } from '#web/features/admin/sidebar-nav.component';
import { ADMIN_BAR_TOP } from '#web/features/admin/web-style';
import { useSidebarOpen } from '#web/shared/lib/sidebar-open.hook';
import { useNavActions } from '#web/shared/ui/nav-actions';
import { NavHeader } from '#web/shared/ui/nav-header.component';
import { RouteLink } from '#web/shared/ui/route-link.component';

const sDefinition = styles({ room: { height: '100%' } });

function AdminBrand() {
  const t = useT();
  return (
    <Row gap={10}>
      <Logo size={19} />
      <Box radius="xs" bg="accent" px={6} py={3}>
        <Text variant="overline" color="accentInk">
          {t('admin.badge')}
        </Text>
      </Box>
    </Row>
  );
}

function AdminServerLink() {
  const { serverInfo } = useAdmin();
  const row = (
    <Sidebar.Item asChild>
      <RouteLink to="/">
        <Sidebar.Leading>
          <Logo markOnly size={17} />
        </Sidebar.Leading>
        <Text variant="label" color="accentText" lines={1}>
          {serverInfo?.name ?? 'KROMA'}
        </Text>
        <Sidebar.Trailing>
          <Icon name="chevron-right" size={17} color="success" />
        </Sidebar.Trailing>
      </RouteLink>
    </Sidebar.Item>
  );
  if (useSidebar().folded) {
    return row;
  }
  return (
    <Box radius="control" bg="surface2" border="borderStrong" overflow="hidden">
      {row}
    </Box>
  );
}

function ServerStatusCard() {
  const t = useT();
  const fmt = useFormat();
  const { serverInfo } = useAdmin();
  if (useSidebar().folded) {
    return null;
  }
  return (
    <Box p={12} radius="lg" bg="surface2" border="border">
      <Row gap={10} mb={6}>
        <PillDot tone="success" size={8} pulse />
        <Text variant="meta" color="success">
          {t('admin.online')}
        </Text>
      </Row>
      <Text variant="meta" lines={1}>
        {serverInfo ? `${serverInfo.hostname} · v${serverInfo.version}` : '…'}
      </Text>
      <Text variant="meta" color="textDim" mt={3}>
        {serverInfo ? t('admin.uptime', { uptime: fmt.uptime(serverInfo.uptimeSec) }) : ''}
      </Text>
    </Box>
  );
}

/** The console's navigation, and the page beside it: a column on a desktop,
 *  folded to its icons on a tablet, a sheet the top bar opens on a phone. */
export function AdminSidebar({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  return (
    <Sidebar.Root collapsible="icon" {...useSidebarOpen()} style={s.room}>
      <Sidebar.Aside>
        <Sidebar.Header>
          <NavHeader brand={<AdminBrand />} />
          <AdminServerLink />
        </Sidebar.Header>
        <Sidebar.Panel>
          <AdminSidebarNav />
        </Sidebar.Panel>
        <Sidebar.Footer>
          <ServerStatusCard />
        </Sidebar.Footer>
        <Sidebar.Handle />
      </Sidebar.Aside>
      {children}
    </Sidebar.Root>
  );
}

/** The phone's pinned bar: the trigger that opens the navigation sheet, the
 *  console's brand, and the controls every navigation band carries. */
export function AdminMobileTopbar() {
  const t = useT();
  const actions = useNavActions();
  const { narrow } = useSidebar();
  if (!narrow) {
    return null;
  }
  return (
    <Box
      role="banner"
      row
      align="center"
      between
      shrink={0}
      px={16}
      pb={10}
      bg="bg"
      style={ADMIN_BAR_TOP}
    >
      <Row gap={8}>
        <Sidebar.Trigger label={t('nav.menu')} />
        <AdminBrand />
      </Row>
      <Row gap={2}>{actions}</Row>
    </Box>
  );
}
