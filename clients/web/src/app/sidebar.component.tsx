import { hasPermission, type Permission } from '@kromatv/client/accounts';
import type { MessageKey } from '@kromatv/i18n';
import { resolveModuleIcon } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  classes,
  type IconName,
  Logo,
  Sidebar,
  styles,
  useHasGlyph,
  useSidebar,
  useStyles,
} from '@kromatv/ui/kit';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { ServerUpdateIndicator, ServerUpdateNotice } from '#web/app/server-update-notice.component';
import { UserChip } from '#web/app/sidebar-account.component';
import { SidebarVersion } from '#web/app/sidebar-version.component';
import { WhatsNewLink } from '#web/app/whats-new-link.component';
import { CATALOG_NAV } from '#web/features/catalog/commands/catalog-nav';
import { useModuleNav } from '#web/modules/module-host-provider.component';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useSidebarOpen } from '#web/shared/lib/navigation/sidebar-open.hook';
import { usePlayerShown } from '#web/shared/lib/playback/player-shown.hook';
import { useKidsSession } from '#web/shared/lib/providers/use-kids-session.hook';
import { useNavActions } from '#web/shared/ui/navigation/nav-actions';
import { NavHeader } from '#web/shared/ui/navigation/nav-header.component';
import { NavItem } from '#web/shared/ui/navigation/nav-item.component';

const ADMIN_CAPS: readonly Permission[] = [
  'users.manage',
  'library.manage',
  'settings.manage',
  'requests.manage',
];

const sDefinition = styles({
  room: { minHeight: '100%', overflowX: 'clip' },
  topbar: {
    position: 'sticky',
    top: 0,
    zIndex: 40,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 0,
    borderBottomWidth: 1,
    borderStyle: 'solid',
    borderBottomColor: 'var(--kroma-border)',
    bg: 'bg/85',
    px: 16,
    pb: 10,
    paddingTop: 'max(0.625rem, env(safe-area-inset-top))',
    backdropFilter: 'blur(16px) saturate(1.4)',
    WebkitBackdropFilter: 'blur(16px) saturate(1.4)',
  },
  logoLink: { display: 'block', color: 'inherit', textDecorationLine: 'none' },
});

/** The catalogue's navigation, and the page beside it: a column on a desktop,
 *  folded to its icons on a tablet, a sheet the top bar opens on a phone, and
 *  nothing while the player fills the window. */
export function AppSidebar({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  const kids = useKidsSession();
  const playing = usePlayerShown();
  return (
    <Sidebar.Root collapsible="icon" {...useSidebarOpen()} style={s.room}>
      {playing ? null : (
        <Sidebar.Aside>
          <Sidebar.Header>
            <NavHeader
              brand={<Logo size={24} kids={kids} />}
              mark={<Logo markOnly size={24} kids={kids} />}
            />
          </Sidebar.Header>
          <Sidebar.Panel>
            <SidebarNav />
          </Sidebar.Panel>
          <Sidebar.Footer>
            <ServerUpdateNotice />
            <UserChip />
            <FooterVersion />
          </Sidebar.Footer>
          <Sidebar.Handle />
        </Sidebar.Aside>
      )}
      {children}
    </Sidebar.Root>
  );
}

function FooterVersion() {
  return useSidebar().folded ? null : <SidebarVersion />;
}

function SidebarNav() {
  const t = useT();
  return (
    <>
      <Sidebar.Group>
        <Sidebar.GroupLabel>{t('nav.discover')}</Sidebar.GroupLabel>
        {CATALOG_NAV.map((item) => (
          <NavItem key={item.to} to={item.to} exact={item.exact} icon={item.icon}>
            {t(item.labelKey)}
          </NavItem>
        ))}
      </Sidebar.Group>
      <Sidebar.Group>
        <Sidebar.GroupLabel>{t('nav.yourSpace')}</Sidebar.GroupLabel>
        <NavItem to="/my-list" icon="bookmark">
          {t('nav.myList')}
        </NavItem>
        <GatedLink caps={['requests.create']} to="/requests" icon="inbox" labelKey="nav.requests" />
        <ModuleNavLinks />
      </Sidebar.Group>
      <MoreLinks />
    </>
  );
}

/** The phone's pinned bar: the trigger that opens the navigation sheet, the
 *  logo home, and the controls every navigation band carries. */
export function MobileTopbar() {
  const s = useStyles(sDefinition);
  const t = useT();
  const actions = useNavActions();
  const kids = useKidsSession();
  const { narrow } = useSidebar();
  const playing = usePlayerShown();
  if (!narrow || playing) {
    return null;
  }
  return (
    <header className={classes(s.topbar)}>
      <Box row align="center" gap={8}>
        <Sidebar.Trigger label={t('nav.menu')} />
        <Link to="/" aria-label="KROMA" className={classes(s.logoLink)}>
          <Logo size={20} kids={kids} />
        </Link>
      </Box>
      <Box row align="center" gap={2}>
        <ServerUpdateIndicator />
        {actions}
      </Box>
    </header>
  );
}

function MoreLinks() {
  const t = useT();
  if (useKidsSession()) {
    return null;
  }
  return (
    <Sidebar.Group>
      <Sidebar.GroupLabel>{t('nav.more')}</Sidebar.GroupLabel>
      <GatedLink caps={['users.manage']} to="/invite" icon="user-plus" labelKey="nav.inviteUser" />
      <NavItem to="/connect" icon="device-desktop">
        {t('nav.connectDevice')}
      </NavItem>
      <GatedLink caps={ADMIN_CAPS} to="/admin" icon="settings" labelKey="nav.server" />
      <WhatsNewLink />
      <NavItem to="/about" icon="info-circle">
        {t('about.title')}
      </NavItem>
    </Sidebar.Group>
  );
}

interface GatedLinkProps {
  caps: readonly Permission[];
  to: string;
  icon: IconName;
  labelKey: MessageKey;
}

function GatedLink({ caps, to, icon, labelKey }: Readonly<GatedLinkProps>) {
  const t = useT();
  const { user } = useAuth();
  if (!user || !caps.some((cap) => hasPermission(user, cap))) {
    return null;
  }
  return (
    <NavItem to={to} icon={icon}>
      {t(labelKey)}
    </NavItem>
  );
}

function ModuleNavLinks() {
  const items = useModuleNav('library');
  const drawn = useHasGlyph();
  return (
    <>
      {items.map((n) => (
        <NavItem key={`${n.moduleId}:${n.to}`} to={n.to} icon={resolveModuleIcon(n.icon, drawn)}>
          {n.label}
        </NavItem>
      ))}
    </>
  );
}
