import { NavigatorNode } from '@kromatv/spatial-nav/react';
import { type ReactNode, useMemo } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { Text, type TextProps } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { type ChangeDetails, defineControl, useControl } from '#ui/lib/control';
import { CONTROL } from '#ui/lib/field/field-shell';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partContext } from '#ui/lib/parts/part-context';
import { sortParts } from '#ui/lib/parts/parts';
import { FoldContext, useSidebarAside, useSidebarRoot } from './sidebar-context';
import { Actions } from './sidebar-faces.component';
import { insetOf, sidebarGroupLabelVariants } from './sidebar-variants';

const groupControl = defineControl('sidebar-group', {
  state: { expanded: true },
  actions: { toggle: ({ expanded }) => ({ expanded: !expanded }) },
});

interface GroupState {
  collapsible: boolean;
  expanded: boolean;
  toggle: () => void;
  beside: boolean;
}

const [GroupContext, useSidebarGroup] = partContext<GroupState>('Sidebar.Group');

const HEADING: Pick<TextProps, 'variant' | 'color' | 'lines'> = {
  variant: 'overline',
  color: 'textDim',
  lines: 1,
};

const sDefinition = styles({
  line: { row: true, align: 'center', gap: 2 },
  grow: { flex: 1, minW: 0 },
});

interface SidebarGroupProps {
  /** Folds under its label, which becomes the control that opens and closes it. */
  collapsible?: boolean;
  /** Present: you own it. Whether a `collapsible` group's rows are shown. */
  expanded?: boolean;
  /** Where a `collapsible` group starts, open by default. */
  defaultExpanded?: boolean;
  /** `details.cancel()` keeps the group as it was. */
  onExpandedChange?: (next: boolean, details: ChangeDetails) => void;
  /** A <Sidebar.GroupLabel> and its <Sidebar.Actions>, then the group's
   *  <Sidebar.Item>s and <Sidebar.Submenu>s. The label and the actions must be
   *  DIRECT children to sit on the label's line. */
  children: ReactNode;
}

function LabelLine({ labels, actions }: Readonly<{ labels: ReactNode; actions: ReactNode }>) {
  const s = useStyles(sDefinition);
  const { beside } = useSidebarGroup('GroupLabel');
  const { icons } = useSidebarAside('Group');
  if (icons) {
    return null;
  }
  if (!beside) {
    return labels;
  }
  return (
    <FocusRegion style={s.line}>
      {labels}
      {actions}
    </FocusRegion>
  );
}

/** A section of the sidebar: a heading, the controls beside it, and its rows. */
function Group({ collapsible = false, children, ...props }: Readonly<SidebarGroupProps>) {
  const [{ expanded, toggle }] = useControl(groupControl, props);
  const [labels, actions, entries] = sortParts(children, GroupLabel, Actions);
  const beside = actions.length > 0;
  const state = useMemo(
    () => ({ collapsible, expanded, toggle, beside }),
    [collapsible, expanded, toggle, beside],
  );
  const name = nameOf(labels);
  return (
    <GroupContext value={state}>
      <Folding collapsible={collapsible}>
        <Box gap={2}>
          <LabelLine labels={labels} actions={actions} />
          {expanded || !collapsible ? (
            <Box role={name ? 'group' : undefined} accessibilityLabel={name} gap={2}>
              {entries}
            </Box>
          ) : null}
        </Box>
      </Folding>
    </GroupContext>
  );
}

function Folding({
  collapsible,
  children,
}: Readonly<{ collapsible: boolean; children: ReactNode }>) {
  const { icons } = useSidebarAside('Group');
  if (!collapsible) {
    return children;
  }
  return (
    <FoldContext value={true}>
      <NavigatorNode key={icons ? 'icons' : 'full'} orientation="vertical">
        {children}
      </NavigatorNode>
    </FoldContext>
  );
}

function GroupToggle({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  const group = useSidebarGroup('GroupLabel');
  const { size } = useSidebarRoot('GroupLabel');
  return (
    <Focusable
      label={nameOf(children)}
      expanded={group.expanded}
      onPress={group.toggle}
      sv={sidebarGroupLabelVariants}
      vars={{ size }}
      style={group.beside ? s.grow : undefined}
    >
      {(state) => (
        <>
          <Box flex minW={0}>
            <Text {...HEADING}>{children}</Text>
          </Box>
          <Icon name={group.expanded ? 'chevron-up' : 'chevron-down'} {...state.slots.icon} />
        </>
      )}
    </Focusable>
  );
}

/** The group's heading. In a `collapsible` group it is the control that opens
 *  and closes it: one stop, with the chevron a face. */
function GroupLabel({ children }: Readonly<{ children: ReactNode }>) {
  const group = useSidebarGroup('GroupLabel');
  const { size } = useSidebarRoot('GroupLabel');
  const m = CONTROL[size];
  if (group.collapsible) {
    return <GroupToggle>{children}</GroupToggle>;
  }
  return (
    <Box
      flex={group.beside}
      minW={0}
      px={insetOf(m)}
      minH={Math.round(m.height * 0.8)}
      justify="center"
    >
      <Text {...HEADING}>{children}</Text>
    </Box>
  );
}

export type { SidebarGroupProps };
export { Group, GroupLabel };
