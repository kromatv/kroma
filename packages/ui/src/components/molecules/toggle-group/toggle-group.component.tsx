import { type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import type { IconName } from '#ui/components/atoms/icon';
import { Toggle, type ToggleVariant } from '#ui/components/atoms/toggle';
import { ButtonGroup } from '#ui/components/molecules/button-group';
import { type ChangeDetails, defineControl, typed, useControl } from '#ui/lib/control';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { FocusColumn, FocusRegion } from '#ui/lib/focus/focus-scope.component';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import { partContext } from '#ui/lib/parts/part-context';

const toggleGroupControl = defineControl('toggle-group', {
  state: { value: typed<readonly string[]>([]) },
  actions: {
    toggle: ({ value }, item: string) => ({
      value: value.includes(item) ? value.filter((held) => held !== item) : [...value, item],
    }),
  },
});

interface ToggleGroupState {
  value: readonly string[];
  toggle: (item: string) => void;
  variant: ToggleVariant | undefined;
  size: ControlSize | undefined;
  disabled: boolean;
}

const [Context, useToggleGroup] = partContext<ToggleGroupState>('ToggleGroup.Root');

interface ToggleGroupRootProps {
  /** The values pressed in, in pressing order. Present: you own them. */
  value?: readonly string[];
  defaultValue?: readonly string[];
  onValueChange?: (next: readonly string[], details: ChangeDetails) => void;
  /** Names the group to assistive tech: what these toggles are toggles of. */
  label: string;
  orientation?: GroupOrientation;
  /** The size every member takes, defaulting to the shell's. */
  size?: ControlSize;
  variant?: ToggleVariant;
  /** Every member at once. A member's own `disabled` still disables it alone. */
  disabled?: boolean;
  /** Px between the members; 0, the default, welds them into one control. */
  gap?: number;
  /** Only a DIRECT child takes its place in the welded shape. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

type MembersProps = Pick<ToggleGroupRootProps, 'label' | 'size' | 'children' | 'style'> & {
  orientation: GroupOrientation;
  gap: number;
};

function Members({ label, orientation, size, gap, children, style }: Readonly<MembersProps>) {
  if (gap === 0) {
    return (
      <ButtonGroup.Root label={label} orientation={orientation} size={size} style={style}>
        {children}
      </ButtonGroup.Root>
    );
  }
  return (
    <Box
      row={orientation === 'horizontal'}
      self="flex-start"
      gap={gap}
      role="group"
      accessibilityLabel={label}
      style={style}
    >
      {children}
    </Box>
  );
}

function Root({
  orientation = 'horizontal',
  variant,
  disabled = false,
  gap = 0,
  ...props
}: Readonly<ToggleGroupRootProps>) {
  const [{ value, toggle }, members] = useControl(toggleGroupControl, props);
  const { size } = members;
  const state = useMemo(
    () => ({ value, toggle, variant, size, disabled }),
    [value, toggle, variant, size, disabled],
  );
  const Group = orientation === 'vertical' ? FocusColumn : FocusRegion;
  return (
    <Context value={state}>
      <Group>
        <Members {...members} orientation={orientation} gap={gap} />
      </Group>
    </Context>
  );
}

interface ToggleGroupItemProps {
  value: string;
  /** Leading glyph; with no children it is the glyph alone, named by `label`. */
  icon?: IconName;
  /** Names it to assistive tech and draws nothing; defaults to the children's text. */
  label?: string;
  disabled?: boolean;
  /** A plain string child is the drawn word; anything else is drawn as it is. */
  children?: ReactNode;
}

/** One toggle of the group, pressed in while its `value` is in the group's. */
function Item({ value, disabled = false, ...face }: Readonly<ToggleGroupItemProps>) {
  const group = useToggleGroup('Item');
  return (
    <Toggle
      {...face}
      variant={group.variant}
      size={group.size}
      disabled={group.disabled || disabled}
      pressed={group.value.includes(value)}
      onPressedChange={() => group.toggle(value)}
    />
  );
}

/**
 * Several toggles, each pressed in or out on its own, reported as one set of
 * values. One value out of a few is a <SegmentGroup>.
 *
 * ```tsx
 * <ToggleGroup.Root label="Text formatting" value={formats} onValueChange={setFormats}>
 *   <ToggleGroup.Item value="bold" icon="bold" label="Bold" />
 *   <ToggleGroup.Item value="italic" icon="italic" label="Italic" />
 * </ToggleGroup.Root>
 * ```
 */
const ToggleGroup = { Root, Item };

export type { ToggleGroupItemProps, ToggleGroupRootProps };
export { ToggleGroup };
