import { Icon, useSidebar, useTheme } from '@kromatv/ui/kit';
import { type BottomTabBarProps, Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';
import { PillTabBar } from '#mobile/components/pill-tab-bar.component';
import { TabSidebar } from '#mobile/components/tab-sidebar.component';
import { TabsRoom } from '#mobile/components/tabs-room.component';
import { useT } from '#mobile/lib/i18n';
import { TABS } from '#mobile/lib/tab-destinations';
import { useAskedKidsForm } from '#mobile/lib/use-asked-kids-form.hook';

function TabBar(props: Readonly<BottomTabBarProps>) {
  return useSidebar().narrow ? <PillTabBar {...props} /> : <TabSidebar {...props} />;
}

const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

// Built once at module level so React sees the same component identity on every
// render of the layout.
const SCREENS = TABS.map((tab) => ({
  ...tab,
  tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => (
    <Icon name={tab.icon} size={size} thickness={1.8} color={String(color)} />
  ),
}));

function TabsNavigator() {
  const t = useT();
  const theme = useTheme();
  const { width } = useSidebar();
  return (
    <Tabs
      tabBar={renderTabBar}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: theme.colors.bg, marginStart: width },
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
