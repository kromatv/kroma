// <ListRow>: one focusable row of a menu or a settings list.
//
// Yoga has no `order` and there is no `:has()` selector, so the Root sorts its
// direct children into the head, middle and tail slots once and publishes what
// it learned through context - the same shape <InputGroup> takes.

import { type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import {
  delegateOf,
  Focusable,
  type FocusableProps,
  type FocusCurrent,
} from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { nameOf } from '#ui/lib/a11y/name-of';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { OnFrost } from '#ui/lib/surface/frost-ground.component';
import { ListGroup } from './list-group.component';
import { ListRowContext } from './list-row-context';
import { Hint, Label, Leading, Middle, Trailing } from './list-row-parts.component';
import { listRowVariants, type RowGround } from './list-row-variants';
import { useRowContent } from './use-row-content.hook';
import { useRowShell } from './use-row-shell.hook';

interface ListRowRootProps extends Omit<FocusableProps, 'children' | 'style' | 'label'> {
  /** Leading glyph, sunk into the kit's icon well. Media that is not a glyph
   *  goes through <ListRow.Leading>. */
  icon?: IconName;
  /** Names the row to assistive tech. It draws NOTHING: the title is
   *  <ListRow.Label>, whose plain text already names the row. Reach for it only
   *  where the middle column is a component that says its words through props
   *  and so has none for the row to read. */
  label?: string;
  /** The control shell's size, defaulting to the group's, then to the app's
   *  (`KitProvider`). */
  size?: ControlSize;
  /** What the row is drawn on: `artwork` (a browse screen, a sign-in splash),
   *  where it blurs and lifts off the picture behind it, or `surface` (a
   *  dialog's card, a settings panel), where it does neither. Defaults to
   *  `artwork`; a member of a <ListRow.Group> is on the group's card whatever
   *  it says. */
  ground?: RowGround;
  /** Whether the row draws the disclosure chevron. Defaults to true for a
   *  pressable row with no <ListRow.Trailing>. Set false for a row that acts in
   *  place: a choice, a toggle, anything that goes nowhere; set true to keep it
   *  after a trailing value, a size or a count, on a row that still leads on.
   *  A glyph's name draws that glyph in its place, for a press that opens
   *  something other than a page: `selector` a picker, `external-link` a site. */
  chevron?: boolean | IconName;
  /** The page or step being shown: announced as current, washed like `selected`, and where a D-pad lands. */
  current?: FocusCurrent;
  /** The row's parts. Only a DIRECT <ListRow.Leading> or <ListRow.Trailing>
   *  child is sorted into its slot, so those two may be written anywhere;
   *  everything else is the middle column, in the order it was written. The
   *  first plain text in that column is the row's accessible name. Under
   *  `asChild` it is instead the one element the row renders as, whose own
   *  children are the parts. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

// The row only CLAIMS a selection where the caller gave it one: a plain
// settings row that announced `selected: false` would be reported as one option
// among several by every screen reader that walked it. And a row that does
// nothing is not a button: left to the default it would announce as one and
// then refuse to activate.
function traitsOf(control: Omit<FocusableProps, 'children' | 'style' | 'label'>) {
  const { asChild = false, onPress, href, role, selected, current, preferred } = control;
  const pressable = onPress !== undefined || asChild;
  const shown = current !== undefined;
  return {
    pressable,
    lit: selected ?? shown,
    preferred: preferred ?? shown,
    role: role ?? (pressable || href !== undefined ? undefined : 'none'),
  };
}

const DISCLOSURE = 'chevron-right';

function endOf(chevron: boolean | IconName): IconName | null {
  if (typeof chevron === 'string') {
    return chevron;
  }
  return chevron ? DISCLOSURE : null;
}

function Root({
  icon,
  label,
  size: askedSize,
  ground: askedGround,
  chevron,
  children,
  style,
  ...control
}: Readonly<ListRowRootProps>) {
  const { pressable, lit, preferred, role } = traitsOf(control);
  const delegate = delegateOf(control.asChild, children);
  const shell = useRowShell({ size: askedSize, ground: askedGround });
  const { size, metrics, standalone, ground, member, frost } = shell;
  const { leading, content, trailing } = useRowContent(delegate.content, icon, size);
  const lead = leading !== null;
  const vars = { size, standalone, ground, pressable, selected: lit, lead };
  const slots = listRowVariants(vars);
  const ctx = useMemo(() => ({ size, metrics, slots }), [size, metrics, slots]);
  const end = endOf(chevron ?? (pressable && trailing.length === 0));

  return (
    <ListRowContext value={ctx}>
      <Focusable
        {...control}
        role={role}
        preferred={preferred}
        label={label ?? nameOf(content)}
        // A row of its own may grow a little; a member of a group may not. The
        // group is one card and the row is flush with the edge that clips it, so
        // a member that scales pushes past that edge and shoves the rule between
        // it and its neighbour. The wash and the ring say the same thing without
        // moving anything.
        focusScale={standalone ? 1.02 : 1}
        sv={listRowVariants}
        vars={vars}
        style={[member, style, frost.style]}
      >
        {(state) =>
          delegate.wrap(
            <>
              {frost.layerFor([state.slots.root, style])}
              <OnFrost coat={frost}>
                {leading}
                <Middle content={content} trailing={trailing} gap={metrics.gap} />
              </OnFrost>
              {end ? <Icon name={end} {...state.slots.chevron} /> : null}
            </>,
          )
        }
      </Focusable>
    </ListRowContext>
  );
}

const ListRow = { Root, Leading, Label, Hint, Trailing, Group: ListGroup };

export type { ListRowSize, RowGround } from './list-row-variants';
export type { ListRowRootProps };
export { ListRow, listRowVariants };
