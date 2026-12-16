import type { TextDirection } from '@kromatv/i18n';
import type { View } from 'react-native';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';

type TabsOrientation = 'horizontal' | 'vertical';

type TabsVariant = 'default' | 'line';

interface TabEntry {
  value: string;
  disabled: boolean;
  name: string | undefined;
}

interface TabsState {
  value: string;
  tabStop: string | undefined;
  tabs: readonly TabEntry[];
  select: (next: string) => void;
  focusTab: (tab: string) => void;
  mount: (tab: string, view: View | null) => void;
  label: string | undefined;
  orientation: TabsOrientation;
  size: ControlSize;
}

const [Context, useTabsPart] = partContext<TabsState>('Tabs.Root');

const [ListContext, useTabsList] = partContext<TabsVariant>('Tabs.List');

type Steps = Readonly<Record<string, -1 | 1>>;

const STEPS: Readonly<Record<TabsOrientation, Readonly<Record<TextDirection, Steps>>>> = {
  horizontal: { ltr: { ArrowLeft: -1, ArrowRight: 1 }, rtl: { ArrowLeft: 1, ArrowRight: -1 } },
  vertical: { ltr: { ArrowUp: -1, ArrowDown: 1 }, rtl: { ArrowUp: -1, ArrowDown: 1 } },
};

function stepFrom(tabs: readonly TabEntry[], from: string, step: -1 | 1): string | undefined {
  for (let at = tabs.findIndex((tab) => tab.value === from) + step; at >= 0; at += step) {
    const tab = tabs[at];
    if (!tab) {
      return undefined;
    }
    if (!tab.disabled) {
      return tab.value;
    }
  }
  return undefined;
}

function tabForKey(key: string, state: TabsState, direction: TextDirection): string | undefined {
  const open = state.tabs.filter((tab) => !tab.disabled);
  if (key === 'Home') {
    return open[0]?.value;
  }
  if (key === 'End') {
    return open.at(-1)?.value;
  }
  const step = STEPS[state.orientation][direction][key];
  return step === undefined ? undefined : stepFrom(state.tabs, state.value, step);
}

export type { TabEntry, TabsOrientation, TabsState, TabsVariant };
export { Context, ListContext, tabForKey, useTabsList, useTabsPart };
