// <Select>: one value from a list, or a set of them under `multiple`. The
// trigger is shared; where the options appear is the shell's decision (see
// ./select-options): a <Dialog> under a D-pad (on tvOS a modal is its own view
// controller, so the remote is confined to the options) and an anchored listbox
// popover under a pointer, with the combobox keyboard the browser's native
// select taught everyone.

import { Children, type ReactNode, useContext, useMemo, useRef } from 'react';
import type { StyleProp, View, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { sv, type Variant } from '#ui/core';
import { bySize, CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import {
  SelectContext,
  type SelectDismissReason,
  SelectInkContext,
  type SelectOpenDetails,
  type SelectOption,
  type SelectState,
  useSelect,
} from './select-context';

export type { SelectOpenReason, SelectValueDetails } from './select-context';
export type { SelectGroupProps } from './select-group.component';
export type { SelectItemProps } from './select-item';

import { Indicator, Item, Media, mediaOf, optionOf } from './select-item';
import { Group, GroupLabel, Separator } from './select-group.component';
import { SelectOptions } from './select-options.component';
import { isEntry, selectTreeOf } from './select-tree';
import {
  type SelectMultipleValueProps,
  type SelectSingleValueProps,
  useSelectControl,
} from './select-control.hook';
import type { SelectPresentation } from './select-surface';

// The trigger IS a field: same well, same metrics table, so a select and an
// entry on one row are the same shape and height (see lib/field-shell).
const PLAIN_INSET = 10;
const PLAIN_REACH = 8;
const PLAIN_GAP = 4;

const triggerVariants = sv({
  slots: {
    root: {
      row: true,
      align: 'center',
      bg: CONTROL.md.bg,
      border: 'borderStrong',
      ':hover': { bg: 'surface3' },
      ':disabled': { opacity: 0.5 },
    },
    ink: { shrink: 1 },
  },
  variants: {
    variant: {
      field: {},
      plain: {
        root: {
          bg: 'transparent',
          borderColor: 'transparent',
          ':hover': { bg: 'tint/10' },
          ':press': { bg: 'tint/18' },
        },
      },
    },
    size: bySize((m) => ({
      root: { gap: m.gap, px: m.px, py: m.py, radius: m.radius, minH: m.line },
      ink: { fontSize: m.fontSize, lineHeight: m.line },
    })),
    invalid: { true: { root: { border: 'danger' } } },
    filled: { true: { ink: { color: 'text' } }, false: { ink: { color: 'textDim' } } },
    block: { true: { root: { self: 'stretch' } } },
  },
  compound: [
    {
      when: { variant: 'plain' },
      style: {
        root: {
          px: PLAIN_INSET,
          py: PLAIN_REACH,
          mx: -PLAIN_INSET,
          my: -PLAIN_REACH,
          gap: PLAIN_GAP,
        },
      },
    },
    { when: { variant: 'plain', filled: true }, style: { ink: { color: 'textMuted' } } },
  ],
  defaults: { variant: 'field', size: 'md', invalid: false, filled: false, block: false },
});

type SelectTriggerVariant = Variant<typeof triggerVariants, 'variant'>;

interface SelectRootBase {
  open?: boolean;
  defaultOpen?: boolean;
  /** `details.reason` says what opened or closed it; `details.cancel()` keeps
   *  it as it was. */
  onOpenChange?: (open: boolean, details: SelectOpenDetails) => void;
  /** Names the control to assistive tech; the trigger announces it with what is
   *  picked. Falls back to `placeholder`. */
  label?: string;
  /** What the trigger reads before anything is picked. No default: the product
   *  is not in this file's language. */
  placeholder?: string;
  /** Where the options appear: `auto` (the default) asks the shell, and then
   *  the platform - a dialog under a D-pad, an anchored popover under a pointer.
   *  Naming one overrides both. */
  presentation?: SelectPresentation;
  disabled?: boolean;
  /** A <Select.Trigger> and the <Select.Item>s, in any order. Only DIRECT
   *  children are collected as options, and the items of a DIRECT
   *  <Select.Group>. */
  children: ReactNode;
}

type SelectSingleRootProps = SelectRootBase & SelectSingleValueProps;
type SelectMultipleRootProps = SelectRootBase & SelectMultipleValueProps;
type SelectRootProps = SelectSingleRootProps | SelectMultipleRootProps;

function Root(props: Readonly<SelectRootProps>) {
  const { label, placeholder, presentation = 'auto', disabled = false, children } = props;
  const anchor = useRef<View>(null);

  const kids = useMemo(() => Children.toArray(children), [children]);
  const { entries, items } = useMemo(() => selectTreeOf(kids), [kids]);
  const options = useMemo(() => items.map((item) => optionOf(item.props)), [items]);
  const control = useSelectControl(props, options);
  const { value: values, multiple, open, setOpen, trigger, select: pick } = control;
  const media = useMemo(
    () => new Map<string, ReactNode>(items.map((item) => [item.props.value, mediaOf(item.props)])),
    [items],
  );
  const picked = useMemo(
    () => options.filter((option) => values.includes(option.value)),
    [options, values],
  );

  const state = useMemo<SelectState>(
    () => ({
      values,
      multiple,
      picked,
      media,
      label,
      placeholder,
      open,
      disabled,
      anchor,
      setOpen,
      trigger,
      pick,
    }),
    [values, multiple, picked, media, label, placeholder, open, disabled, setOpen, trigger, pick],
  );

  return (
    <SelectContext value={state}>
      {kids.filter((node) => !isEntry(node))}
      <SelectOptions
        open={open}
        presentation={presentation}
        label={label ?? placeholder}
        options={options}
        entries={entries}
        values={values}
        multiple={multiple}
        onPick={pick}
        onDismiss={(reason: SelectDismissReason) => setOpen(false, reason)}
        anchor={anchor}
      />
    </SelectContext>
  );
}

interface SelectTriggerProps extends Omit<
  FocusableProps,
  'children' | 'sv' | 'vars' | 'role' | 'label' | 'expanded' | 'disabled' | 'onPress' | 'style'
> {
  /** `field` (the default) wears the control shell's well, beside the entries
   *  of a form; `plain` is the value at the end of a list row: no well, no
   *  edge, the pick in a quieter ink. It takes the room of its words alone, so
   *  its chevron ends where a switch does; the press reaches further. */
  variant?: SelectTriggerVariant;
  /** The control shell's size; see <TextField>. */
  size?: ControlSize;
  invalid?: boolean;
  /** Stretch to the width of the parent. */
  block?: boolean;
  style?: StyleProp<ViewStyle>;
  /** What the well holds. Defaults to <Select.Value>; the chevron is drawn
   *  after it either way. */
  children?: ReactNode;
}

function Trigger({
  variant = 'field',
  size,
  invalid = false,
  block = false,
  style,
  children,
  ...focusProps
}: Readonly<SelectTriggerProps>) {
  const entryDefaults = useEntryDefaults();
  const { label, placeholder, picked, open, disabled, anchor, trigger } = useSelect('Trigger');
  const shell = size ?? entryDefaults.size;
  return (
    <Focusable
      {...focusProps}
      ref={anchor}
      role="combobox"
      expanded={open}
      label={triggerName(label, placeholder, picked)}
      disabled={disabled}
      onPress={trigger}
      sv={triggerVariants}
      vars={{ variant, size: shell, invalid, filled: picked.length > 0, block }}
      style={style}
    >
      {(state) => (
        <>
          <SelectInkContext value={state.slots.ink}>{children ?? <Value />}</SelectInkContext>
          <Box flex />
          <Icon name="chevron-down" size={16} color="textDim" />
        </>
      )}
    </Focusable>
  );
}

function triggerName(
  label: string | undefined,
  placeholder: string | undefined,
  picked: readonly SelectOption[],
): string | undefined {
  if (picked.length === 0) {
    return label ?? placeholder;
  }
  const names = picked.map((option) => option.label).join(', ');
  return label ? `${label}: ${names}` : names;
}

/** What is picked, rendered inside the trigger: the option's mark and label, or
 *  the placeholder while nothing is. A `multiple` select names the first pick
 *  and counts the rest; assistive tech hears them all. */
function Value() {
  const { picked, placeholder, media } = useSelect('Value');
  const ink = useContext(SelectInkContext);
  const [first, ...rest] = picked;
  return (
    <>
      {first ? media.get(first.value) : null}
      <Text variant="body" lines={1} style={ink}>
        {first?.label ?? placeholder ?? ''}
      </Text>
      {rest.length > 0 ? (
        <Text variant="meta" color="textDim">
          {`+${rest.length}`}
        </Text>
      ) : null}
    </>
  );
}

const Select = { Root, Trigger, Value, Item, Media, Indicator, Group, GroupLabel, Separator };

export type {
  SelectDismissReason,
  SelectMultipleRootProps,
  SelectOpenDetails,
  SelectOption,
  SelectPresentation,
  SelectRootProps,
  SelectSingleRootProps,
  SelectTriggerProps,
  SelectTriggerVariant,
};
export { Select, triggerVariants as selectTriggerVariants };
