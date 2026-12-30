import { Icon, useDirection, useSidebar, useTheme } from '@kromatv/ui/kit';
import { type BottomTabBarProps, Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';
import { PillTabBar } from '#mobile/components/pill-tab-bar.component';
import { SideTabBar } from '#mobile/components/side-tab-bar.component';
import { TabSidebar } from '#mobile/components/tab-sidebar.component';
import { TabsRoom } from '#mobile/components/tabs-room.component';
import { guarded } from '#mobile/components/under-bar-layout';
import { roomBeside, tabBarKind, useBarColumn } from '#mobile/lib/bar-column';
import { useT } from '#mobile/lib/i18n';
import { TABS } from '#mobile/lib/tab-destinations';
import { useAskedKidsForm } from '#mobile/lib/use-asked-kids-form.hook';

const TAB_BARS = { side: SideTabBar, pill: PillTabBar, sidebar: TabSidebar };

function TabBar(props: Readonly<BottomTabBarProps>) {
  const Bar = TAB_BARS[tabBarKind({ column: useBarColumn(), narrow: useSidebar().narrow })];
  return <Bar {...props} />;
}

const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

// Built once, so React sees the same component on every render.
const SCREENS = TABS.map((tab) => ({
  ...tab,
  tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => (
    <Icon name={tab.icon} size={size} thickness={1.8} color={String(color)} />
  ),
}));

function TabsNavigator() {
  const t = useT();
  const theme = useTheme();
  const room = roomBeside(useSidebar().width, useBarColumn(), useDirection());
  return (
    <Tabs
      tabBar={renderTabBar}
      screenLayout={guarded}
      screenOptions={{
        headerShown: false,
        sceneStyle: {
          backgroundColor: theme.colors.bg,
          marginStart: room.start,
          marginEnd: room.end,
        },
      }}
    >
      {SCREENS.map(({ name, title, tabBarIcon }) => (
        <Tabs.Screen key={name} name={name} options={{ title: t(title), tabBarIcon }} />
      ))}
    </Tabs>
  );
}

export default function TabsLayout() {
  useAskedKidsForm();
  return (
    <TabsRoom>
      <TabsNavigator />
    </TabsRoom>
  );
}
