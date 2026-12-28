import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Icon, type IconName, type IconProps } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { type StyleDecl, svFor, type Variant } from '#ui/core';
import { type ChangeDetails, defineControl, useControl } from '#ui/lib/control';
import { bySize, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { useGroupMember } from '#ui/lib/parts/group-shape';
import { nameOf } from '#ui/lib/a11y/name-of';

const toggleVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: { row: true, center: true, ':disabled': { opacity: 0.5 } },
    label: { font: 'ui', fontWeight: '600', color: 'text/75' },
    icon: { color: 'text/75' },
  },
  variants: {
    variant: {
      default: {
        root: { bg: 'transparent', ':hover': { bg: 'tint/10' }, ':press': { bg: 'tint/18' } },
      },
      outline: {
        root: {
          bg: 'tint/4',
          border: 'borderStrong',
          ':hover': { bg: 'tint/12', borderColor: 'tint/34' },
          ':press': { bg: 'tint/20', borderColor: 'tint/44' },
        },
      },
    },
    pressed: {
      true: {
        root: {
          bg: 'accentSoft',
          ':hover': { bg: 'accentSoftHover' },
          ':press': { bg: 'accentSoftHover' },
        },
        label: { color: 'accentText' },
        icon: { color: 'accentText' },
      },
    },
    size: bySize((m) => ({
      root: {
        gap: Math.round(m.gap / 2),
        px: Math.round(m.px / 2),
        py: m.py,
        minH: m.height,
        minW: m.height,
        radius: m.radius,
      },
      label: { fontSize: m.fontSize, lineHeight: m.line },
      icon: { size: Math.round(m.fontSize * 1.2) },
    })),
  },
  compound: [
    {
      when: { variant: 'outline', pressed: true },
      style: {
        root: {
          borderColor: 'accentWash/45',
          ':hover': { borderColor: 'accentWash/60' },
          ':focus': { borderColor: 'transparent' },
        },
      },
    },
  ],
  defaults: { variant: 'default', pressed: false, size: 'md' },
});

type ToggleVariant = Variant<typeof toggleVariants, 'variant'>;

const toggleControl = defineControl('toggle', {
  state: { pressed: false },
  actions: { toggle: ({ pressed }) => ({ pressed: !pressed }) },
});

interface ToggleProps extends Omit<
  FocusableProps,
  | 'asChild'
  | 'children'
  | 'checked'
  | 'href'
  | 'label'
  | 'onPress'
  | 'pressed'
  | 'role'
  | 'selected'
  | 'style'
  | 'sv'
  | 'vars'
> {
  /** Present: you own the state. Absent: it runs itself from `defaultPressed`. */
  pressed?: boolean;
  defaultPressed?: boolean;
  /** `details.cancel()` keeps the toggle as it was. */
  onPressedChange?: (next: boolean, details: ChangeDetails) => void;
  variant?: ToggleVariant;
  /** Defaults to the group's inside a <ButtonGroup>, then to the app's. */
  size?: ControlSize;
  /** Leading glyph; with no children it is the glyph alone, named by `label`. */
  icon?: IconName;
  /** Names it to assistive tech and draws nothing; defaults to the children's text. */
  label?: string;
  /** A plain string child is the drawn word; anything else is drawn as it is. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function useMember(size?: ControlSize, onFocus?: () => void, onBlur?: () => void) {
  const entryDefaults = useEntryDefaults();
  const group = useGroupMember(onFocus, onBlur);
  return { group, shell: size ?? group.size ?? entryDefaults.size };
}

/** A two-state button: pressed in or out, and announced as a button with its
 *  pressed state. Inside a <ButtonGroup> it takes the member's shape. */
function Toggle({
  variant = 'default',
  size,
  icon,
  label,
  children,
  style,
  onFocus,
  onBlur,
  ...props
}: Readonly<ToggleProps>) {
  const [{ pressed, toggle }, focusProps] = useControl(toggleControl, props);
  const { group, shell } = useMember(size, onFocus, onBlur);
  return (
    <Focusable
      {...focusProps}
      pressed={pressed}
      label={label ?? nameOf(children)}
      onPress={toggle}
      onFocus={group.onFocus}
      onBlur={group.onBlur}
      sv={toggleVariants}
      vars={{ variant, pressed, size: shell }}
      style={[group.style, style]}
    >
      {(state) => <ToggleFace icon={icon} slots={state.slots} content={children} />}
    </Focusable>
  );
}

function ToggleFace({
  icon,
  slots,
  content,
}: Readonly<{ icon?: IconName; slots: ReturnType<typeof toggleVariants>; content?: ReactNode }>) {
  return (
    <>
      {icon ? <Icon name={icon} {...slots.icon} /> : null}
      {typeof content === 'string' ? <Text style={slots.label}>{content}</Text> : content}
    </>
  );
}

export type { ToggleProps, ToggleVariant };
export { Toggle, toggleVariants };
