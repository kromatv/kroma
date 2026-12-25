import { activeTheme, type CornerValue, radiusValue, styles, useStyleScope } from '#ui/core';

// React Native has no `:first-child`, so the group counts its children and gives each its position
// through a context (lib/group-shape). Not `cloneElement`: a member is often wrapped in a
// <Tooltip> or a <Menu> trigger, which would take the props.

import { Children, isValidElement, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';

import { HAND } from '#ui/lib/pointer/cursor';
import { bySize, CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import {
  type GroupOrientation,
  type GroupPosition,
  GroupSlotContext,
  groupSlot,
  useGroupShape,
  useGroupSlot,
} from '#ui/lib/parts/group-shape';

const CLUSTER_GAP = 8;

interface ButtonGroupRootProps {
  orientation?: GroupOrientation;
  /** Names the group to assistive tech: what these controls are controls of. */
  label: string;
  /** The group's outer corner, by token name or in px. Defaults to the one
   *  that goes with `size`. */
  radius?: CornerValue;
  /** The size members fall back to, defaulting to the shell's. A member's own
   *  `size` still wins. */
  size?: ControlSize;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

// A nested group takes only the size and the corner from the slot it was given, so its own ends
// stay rounded.
function useGroupShell({ size, radius }: Pick<ButtonGroupRootProps, 'size' | 'radius'>) {
  const scope = useStyleScope();
  const entryDefaults = useEntryDefaults();
  const outer = useGroupSlot();
  const shell = size ?? outer?.size ?? entryDefaults.size;
  const asked = radius ?? outer?.radius ?? CONTROL[shell].radius;
  return { shell, corner: radiusValue(asked, undefined, activeTheme(scope.theme)) };
}

function Root({
  orientation = 'horizontal',
  label,
  radius,
  size,
  style,
  children,
}: Readonly<ButtonGroupRootProps>) {
  const { shell, corner } = useGroupShell({ size, radius });
  const items = Children.toArray(children);
  const clustered = items.some(isGroup);
  return (
    <Box
      row={orientation === 'horizontal'}
      self="flex-start"
      gap={clustered ? CLUSTER_GAP : 0}
      // Deliberately not `accessible`: iOS would merge the members into one element and lose their
      // labels.
      role="group"
      accessibilityLabel={label}
      style={[HAND, style]}
    >
      {items.map((child, index) => (
        <GroupSlotContext
          key={slotKey(child, index)}
          value={groupSlot(
            orientation,
            clustered ? 'only' : positionAt(index, items.length),
            corner,
            shell,
          )}
        >
          {child}
        </GroupSlotContext>
      ))}
    </Box>
  );
}

interface ButtonGroupAddonProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** A chip nothing can press, shaped like the members around it: a protocol, a
 *  domain suffix, the unit a neighbouring value is counted in. */
function Addon({ children, style }: Readonly<ButtonGroupAddonProps>) {
  const entryDefaults = useEntryDefaults();
  const shape = useGroupShape();
  const size = useGroupSlot()?.size ?? entryDefaults.size;
  const metrics = CONTROL[size];
  return (
    <Box
      row
      center
      px={metrics.px}
      minH={metrics.height}
      bg="surface2"
      border="borderStrong"
      radius={metrics.radius}
      style={[shape, style]}
    >
      <Text color="textDim" style={chip[size]}>
        {children}
      </Text>
    </Box>
  );
}

/** A hairline between two members, for the variants that carry no border of
 *  their own. It occupies a child slot, so the member after it is still shaped
 *  as the member after it. */
function Separator() {
  const vertical = useGroupSlot()?.orientation === 'vertical';
  return <Box bg="borderStrong" style={vertical ? s.horizontalLine : s.verticalLine} />;
}

const s = styles({
  verticalLine: { w: 1, self: 'stretch' },
  horizontalLine: { h: 1, self: 'stretch' },
});

const chip = styles(bySize((m) => ({ fontSize: m.fontSize, fontWeight: '600' as const })));

function positionAt(index: number, count: number): GroupPosition {
  if (count === 1) {
    return 'only';
  }
  if (index === 0) {
    return 'first';
  }
  if (index === count - 1) {
    return 'last';
  }
  return 'middle';
}

function isGroup(child: ReactNode): boolean {
  return isValidElement(child) && child.type === Root;
}

function slotKey(child: ReactNode, index: number): string {
  return isValidElement(child) && child.key !== null ? String(child.key) : `slot-${index}`;
}

const ButtonGroup = { Root, Addon, Separator };

export type { ButtonGroupAddonProps, ButtonGroupRootProps };
export { ButtonGroup };
