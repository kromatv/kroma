import { type ReactNode, useCallback, useEffect } from 'react';
import type { View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName, type IconProps } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { sharedStyle, type StyleDecl, svFor, useStyleScope, useSv } from '#ui/core';
import { nestedRadius } from '#ui/core/tokens';
import { warnInDevelopment } from '#ui/lib/dev-warning';
import { bySize, CONTROL, type ControlSize, controlRadius } from '#ui/lib/field/field-shell';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partContext } from '#ui/lib/parts/part-context';
import { MEMBER_INSET } from '#ui/lib/focus-ring/ring-scope';
import { useTabsList, useTabsPart } from './tabs-context';

const tabsVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: { row: true, center: true, _hover: { bg: 'tint/8' }, _press: { bg: 'tint/14' } },
    label: { font: 'ui', fontWeight: '600', color: 'textMuted' },
    icon: { color: 'textMuted' },
  },
  variants: {
    variant: { default: {}, line: {} },
    size: bySize((m) => ({
      root: { gap: Math.round(m.gap / 2), px: m.px, py: m.py - MEMBER_INSET, minH: m.line },
      label: { fontSize: m.fontSize, lineHeight: m.line },
      icon: { size: Math.round(m.fontSize * 1.2) },
    })),
    orientation: {
      horizontal: {},
      vertical: { root: { justify: 'flex-start' } },
    },
    selected: {
      true: { label: { color: 'text' }, icon: { color: 'text' } },
    },
  },
  compound: [
    {
      when: { variant: 'default', selected: true },
      style: {
        root: {
          bg: 'accentSoft',
          _hover: { bg: 'accentSoftHover' },
          _press: { bg: 'accentSoftHover' },
        },
        label: { color: 'accentText' },
        icon: { color: 'accentText' },
      },
    },
  ],
  defaults: { variant: 'default', size: 'md', orientation: 'horizontal', selected: false },
});

type TabSlots = ReturnType<typeof tabsVariants>;

const [ItemContext, useTabFace] = partContext<TabSlots>('Tabs.Item');

interface TabsItemProps {
  value: string;
  /** Leading glyph; with no <Tabs.Label> it is the glyph alone, named by `label`. */
  icon?: IconName;
  /** Names the tab and its panel, and draws nothing; defaults to the Label's text. */
  label?: string;
  /** Stays in the list, out of reach: the arrows and the remote pass over it. */
  disabled?: boolean;
  children?: ReactNode;
}

function useTab(value: string) {
  const recipe = useSv(tabsVariants);
  const scope = useStyleScope();
  const tabs = useTabsPart('Item');
  const variant = useTabsList('Item');
  const selected = value === tabs.value;
  const vars = { variant, size: tabs.size, orientation: tabs.orientation, selected };
  const { mount } = tabs;
  const keep = useCallback((view: View | null) => mount(value, view), [mount, value]);
  const radius = nestedRadius(controlRadius(CONTROL[tabs.size], scope), MEMBER_INSET);
  const corner = sharedStyle(`tabs:corner:${radius}`, { radius }, scope);
  const listed = tabs.tabs.some((tab) => tab.value === value);
  useEffect(() => {
    if (!listed) {
      warnInDevelopment(
        `<Tabs.Item value="${value}"> is not a direct child of a <Tabs.List> written directly in its <Tabs.Root>: the arrow keys pass over it and its panel goes unnamed.`,
      );
    }
  }, [listed, value]);
  return { tabs, variant, selected, vars, slots: recipe(vars), keep, corner };
}

/** One tab: the whole entry is the control, and moving the focus onto it is
 *  what selects it. */
function Item({ value, icon, label, disabled, children }: Readonly<TabsItemProps>) {
  const { tabs, variant, selected, vars, slots, keep, corner } = useTab(value);
  return (
    <ItemContext value={slots}>
      <Focusable
        ref={keep}
        role="tab"
        selected={selected}
        preferred={value === tabs.tabStop}
        tabbable={value === tabs.tabStop}
        label={label ?? nameOf(children)}
        disabled={disabled}
        onPress={() => tabs.select(value)}
        onFocus={() => tabs.select(value)}
        sv={tabsVariants}
        vars={vars}
        style={corner}
      >
        {icon ? <Icon name={icon} {...slots.icon} /> : null}
        {children}
        {selected && variant === 'line' ? (
          <Underline size={tabs.size} vertical={tabs.orientation === 'vertical'} />
        ) : null}
      </Focusable>
    </ItemContext>
  );
}

function Underline({ size, vertical }: Readonly<{ size: ControlSize; vertical: boolean }>) {
  const inset = Math.round(CONTROL[size].px / 2);
  if (vertical) {
    return <Box absolute top={inset} bottom={inset} end={0} w={2} radius="pill" bg="accent" />;
  }
  return <Box absolute bottom={0} start={inset} end={inset} h={2} radius="pill" bg="accent" />;
}

/** The tab's drawn title; its plain text is the tab's accessible name. */
function Label({ children }: Readonly<{ children: ReactNode }>) {
  const slots = useTabFace('Label');
  return <Text style={slots.label}>{children}</Text>;
}

export type { TabsItemProps };
export { Item, Label, tabsVariants };
