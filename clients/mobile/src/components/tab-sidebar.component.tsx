import { Box, Logo, Sidebar, useSidebar } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { Avatar } from '#mobile/components/avatar.component';
import { useT } from '#mobile/lib/i18n';
import { useAppModulePages } from '#mobile/lib/modules/app-module-pages';
import { profileIdentity } from '#mobile/lib/profile-identity';
import { useClient, useSession } from '#mobile/lib/session';
import { ACCOUNT_TAB, pressTab, type TabPress, tabIcon } from '#mobile/lib/tab-destinations';

interface TabRoute {
  key: string;
  name: string;
}

/** What the sidebar reads from the tab navigator: its routes, the one shown,
 *  each one's title, and how a press reaches it. */
export interface SidebarTabs extends TabPress {
  state: { index: number; routes: readonly TabRoute[] };
  descriptors: Readonly<Record<string, { options: { title?: string } } | undefined>>;
}

interface TabRowProps {
  bar: SidebarTabs;
  route: TabRoute;
}

const BRAND_H = 48;
const LOCKUP_H = 22;
const MARK = 30;
const AVATAR = 28;

function Brand() {
  const { folded } = useSidebar();
  const kids = useSession().user?.kids === true;
  if (folded) {
    return (
      <Box h={BRAND_H} center>
        <Logo markOnly size={MARK} kids={kids} />
      </Box>
    );
  }
  return (
    <Box h={BRAND_H} justify="center" ps={8}>
      <Logo size={LOCKUP_H} kids={kids} />
    </Box>
  );
}

const isShown = (bar: SidebarTabs, route: TabRoute) =>
  bar.state.routes[bar.state.index]?.key === route.key;

function TabRow({ bar, route }: Readonly<TabRowProps>) {
  const focused = isShown(bar, route);
  const label = bar.descriptors[route.key]?.options.title ?? route.name;
  return (
    <Sidebar.Item
      icon={tabIcon(route.name)}
      current={focused}
      onPress={() => pressTab(bar, { key: route.key, focused })}
    >
      {label}
    </Sidebar.Item>
  );
}

function ModulePageRows() {
  const router = useRouter();
  return useAppModulePages().map((page) => (
    <Sidebar.Item key={page.key} icon={page.icon} onPress={() => router.push(page.href)}>
      {page.label}
    </Sidebar.Item>
  ));
}

function AccountRow({ bar, route }: Readonly<TabRowProps>) {
  const t = useT();
  const identity = profileIdentity(useSession().user);
  const avatar = useClient().media.artwork.resolve(identity.avatarPath);
  const focused = isShown(bar, route);
  return (
    <Sidebar.Item
      label={`${identity.name}, ${t('nav.account')}`}
      current={focused}
      onPress={() => pressTab(bar, { key: route.key, focused })}
    >
      <Sidebar.Leading>
        <Avatar uri={avatar} name={identity.name} size={AVATAR} />
      </Sidebar.Leading>
      <Sidebar.Label>{identity.name}</Sidebar.Label>
      <Sidebar.Hint>{t('nav.account')}</Sidebar.Hint>
    </Sidebar.Item>
  );
}

/** The tabs as a sidebar over the start edge, for a regular width: the brand,
 *  the destinations, the pages modules add outside the console after them, and
 *  the signed-in profile at its foot. Folded to a rail it keeps every
 *  destination, each name drawn under its glyph. */
export function TabSidebar(bar: Readonly<SidebarTabs>) {
  const routes = bar.state.routes.filter((route) => route.name !== ACCOUNT_TAB);
  const account = bar.state.routes.find((route) => route.name === ACCOUNT_TAB);
  return (
    <Box absolute top={0} bottom={0} start={0} row>
      <Sidebar.Aside>
        <Sidebar.Header>
          <Brand />
        </Sidebar.Header>
        <Sidebar.Panel>
          <Sidebar.Group>
            {routes.map((route) => (
              <TabRow key={route.key} bar={bar} route={route} />
            ))}
            <ModulePageRows />
          </Sidebar.Group>
        </Sidebar.Panel>
        {account ? (
          <Sidebar.Footer>
            <AccountRow bar={bar} route={account} />
          </Sidebar.Footer>
        ) : null}
      </Sidebar.Aside>
    </Box>
  );
}
