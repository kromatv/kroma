import { type ReactNode, useMemo, useRef } from 'react';
import type { StyleProp, View, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { type ChangeDetails, defineControl, useControl } from '#ui/lib/control';
import { CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partsOf, sortParts } from '#ui/lib/parts/parts';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import {
  Context,
  type TabEntry,
  type TabsOrientation,
  type TabsState,
  useTabsPart,
} from './tabs-context';
import { Item, Label } from './tabs-item';
import { List } from './tabs-list.component';

type TabHost = View & { focus?: () => void };

const tabsControl = defineControl('tabs', {
  state: { value: '' },
  actions: { select: (_now, next: string) => ({ value: next }) },
});

function tabsOf(children: ReactNode): TabEntry[] {
  return partsOf(children, List).flatMap((list) =>
    partsOf(list.props.children, Item).map(({ props: tab }) => ({
      value: tab.value,
      disabled: tab.disabled === true,
      name: tab.label ?? nameOf(tab.children),
    })),
  );
}

function openTab(tabs: readonly TabEntry[], value: string): string | undefined {
  const asked = tabs.find((tab) => tab.value === value && !tab.disabled);
  return (asked ?? tabs.find((tab) => !tab.disabled))?.value;
}

function useTabHosts() {
  const hosts = useRef(new Map<string, TabHost | null>());
  const mount = useStableCallback((tab: string, view: View | null) => {
    hosts.current.set(tab, view);
  });
  const focusTab = useStableCallback((tab: string) => hosts.current.get(tab)?.focus?.());
  return { mount, focusTab };
}

interface TabsRootProps {
  /** Present: you own it. A value naming no tab shows the first one open. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (next: string, details: ChangeDetails) => void;
  /** Names the tablist to assistive tech: what the tabs are tabs of. */
  label?: string;
  /** `vertical` stacks the tabs at the start, beside the panels. */
  orientation?: TabsOrientation;
  /** The control shell's size, defaulting to the app's. */
  size?: ControlSize;
  /** The Panels and the List, a DIRECT child so the Root reads its tabs. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function shownTab(tabs: readonly TabEntry[], value: string): string {
  return tabs.some((tab) => tab.value === value) ? value : (openTab(tabs, value) ?? value);
}

function useTabs({
  label,
  orientation = 'horizontal',
  size,
  children,
  ...props
}: Readonly<TabsRootProps>): TabsState {
  const [{ value, select }] = useControl(tabsControl, props);
  const entryDefaults = useEntryDefaults();
  const { mount, focusTab } = useTabHosts();
  const shell = size ?? entryDefaults.size;
  return useMemo(() => {
    const tabs = tabsOf(children);
    const shown = shownTab(tabs, value);
    const tabStop = openTab(tabs, shown);
    return {
      value: shown,
      tabStop,
      tabs,
      select,
      focusTab,
      mount,
      label,
      orientation,
      size: shell,
    };
  }, [children, value, select, focusTab, mount, label, orientation, shell]);
}

function Root(props: Readonly<TabsRootProps>) {
  const state = useTabs(props);
  return (
    <Context value={state}>
      <Placed orientation={state.orientation} gap={CONTROL[state.size].gap} style={props.style}>
        {props.children}
      </Placed>
    </Context>
  );
}

function Placed({
  orientation,
  gap,
  style,
  children,
}: Readonly<{
  orientation: TabsOrientation;
  gap: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}>) {
  if (orientation === 'horizontal') {
    return (
      <Box gap={gap} style={style}>
        {children}
      </Box>
    );
  }
  const [lists, panels] = sortParts(children, List);
  return (
    <Box row align="flex-start" gap={gap} style={style}>
      {lists}
      <Box grow={1} shrink={1} gap={gap}>
        {panels}
      </Box>
    </Box>
  );
}

interface TabsPanelProps {
  value: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** The region one tab shows. Only the selected tab's panel is drawn, named
 *  after its tab. */
function Panel({ value, children, style }: Readonly<TabsPanelProps>) {
  const tabs = useTabsPart('Panel');
  if (value !== tabs.value) {
    return null;
  }
  return (
    <Box
      role="tabpanel"
      accessibilityLabel={tabs.tabs.find((tab) => tab.value === value)?.name}
      style={style}
    >
      {children}
    </Box>
  );
}

/**
 * A set of panels shown one at a time, picked from a list of tabs. Moving the
 * focus onto a tab selects it, so the D-pad and the arrow keys both turn the
 * page.
 *
 * ```tsx
 * <Tabs.Root label="Project" defaultValue="overview">
 *   <Tabs.List>
 *     <Tabs.Item value="overview">
 *       <Tabs.Label>Overview</Tabs.Label>
 *     </Tabs.Item>
 *     <Tabs.Item value="reports">
 *       <Tabs.Label>Reports</Tabs.Label>
 *     </Tabs.Item>
 *   </Tabs.List>
 *   <Tabs.Panel value="overview">…</Tabs.Panel>
 *   <Tabs.Panel value="reports">…</Tabs.Panel>
 * </Tabs.Root>
 * ```
 */
const Tabs = { Root, List, Item, Label, Panel };

export type { TabsOrientation, TabsVariant } from './tabs-context';
export type { TabsItemProps } from './tabs-item';
export { tabsVariants } from './tabs-item';
export type { TabsListProps } from './tabs-list.component';
export type { TabsPanelProps, TabsRootProps };
export { Tabs };
