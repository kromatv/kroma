import { sv, useSv } from '#ui/core';
import { Box } from '#ui/components/atoms/box';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';

import { type ChangeDetails, defineControl, useControl } from '#ui/lib/control';

type CheckboxSize = 'sm' | 'tv';

const checkboxControl = defineControl('checkbox', {
  state: { checked: false },
  actions: { toggle: ({ checked }) => ({ checked: !checked }) },
});

const BOX = { sm: 20, tv: 28 } as const;

const checkboxVariants = sv({
  base: {
    center: true,
    radius: 'xs',
    border: 'borderStrong',
    bg: 'tint/6',
    _disabled: { opacity: 0.5 },
  },
  variants: {
    size: {
      sm: { w: BOX.sm, h: BOX.sm },
      tv: { w: BOX.tv, h: BOX.tv, radius: 'sm' },
    },
    /** Checked and mixed both paint the amber fill: a parent row of a partly
     *  selected group is as much "acted on" as a fully selected one. The hover
     *  lives per state so a filled box hovers up the amber ladder rather than
     *  back down to the white wash under its near-black mark (see <Chip>). */
    checked: {
      true: {
        bg: 'accent',
        border: 'accent',
        _hover: { bg: 'accentHover', border: 'accentHover' },
      },
      false: { _hover: { bg: 'tint/12', border: 'tint/32' } },
    },
    invalid: { true: { border: 'danger', _hover: { border: 'danger' } } },
  },
  defaults: { size: 'sm', checked: false, invalid: false },
});

interface CheckboxProps extends Omit<
  FocusableProps,
  'children' | 'onPress' | 'role' | 'checked' | 'style'
> {
  /** Present: you own the state (controlled). Absent: it runs itself from
   *  `defaultChecked` and reports through `onCheckedChange`. */
  checked?: boolean;
  defaultChecked?: boolean;
  /** Some of the things under this one are checked. Announced as `mixed`, and
   *  a press from here checks them all. */
  indeterminate?: boolean;
  /** `details.cancel()` keeps the box as it was. */
  onCheckedChange?: (next: boolean, details: ChangeDetails) => void;
  size?: CheckboxSize;
  invalid?: boolean;
}

/** The many-of-N control: a <Switch> says "this is on", a checkbox says "this one
 *  is included". It toggles on Select and paints its state as a FILL rather than
 *  a mark alone, so it reads from three metres. */
function Checkbox({
  indeterminate = false,
  size = 'sm',
  invalid = false,
  ...props
}: Readonly<CheckboxProps>) {
  const [{ checked, toggle }, focusProps] = useControl(checkboxControl, props);
  const on = checked || indeterminate;
  return (
    <Focusable
      {...focusProps}
      role="checkbox"
      checked={indeterminate ? 'mixed' : checked}
      onPress={toggle}
      sv={checkboxVariants}
      vars={{ size, checked: on, invalid }}
    >
      <CheckboxMark checked={checked} indeterminate={indeterminate} size={size} />
    </Focusable>
  );
}

interface CheckboxFaceProps {
  checked: boolean;
  indeterminate?: boolean;
  size?: CheckboxSize;
  invalid?: boolean;
}

/**
 * The checkbox's visuals alone, with nothing pressable about them: for a row
 * that is itself the control (see <ChoiceList>), where a focusable checkbox
 * would be a second stop the D-pad has to fight past.
 */
function CheckboxFace({
  checked,
  indeterminate = false,
  size = 'sm',
  invalid = false,
}: Readonly<CheckboxFaceProps>) {
  const checkboxVariantsScoped = useSv(checkboxVariants);

  return (
    <Box style={checkboxVariantsScoped({ size, checked: checked || indeterminate, invalid }).root}>
      <CheckboxMark checked={checked} indeterminate={indeterminate} size={size} />
    </Box>
  );
}

function CheckboxMark({
  checked,
  indeterminate,
  size,
}: Readonly<{ checked: boolean; indeterminate: boolean; size: CheckboxSize }>) {
  if (!checked && !indeterminate) {
    return null;
  }
  return (
    <Icon
      name={indeterminate && !checked ? 'minus' : 'check'}
      size={Math.round(BOX[size] * 0.7)}
      thickness={3}
      color="accentInk"
    />
  );
}

export type { CheckboxFaceProps, CheckboxProps, CheckboxSize };
export { Checkbox, CheckboxFace, checkboxVariants };
