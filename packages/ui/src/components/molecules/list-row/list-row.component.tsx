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
import { ListLine } from './list-line.component';
import { ListRowContext } from './list-row-context';
import { Hint, Label, Leading, Middle, Trailing } from './list-row-parts.component';
import { listRowVariants, type RowGround, type RowTone } from './list-row-variants';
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
   *  (`KitProvider`). A phone's width draws `sm` as `md`. */
  size?: ControlSize;
  /** What the row is drawn on: `artwork` (a browse screen, a sign-in splash),
   *  where it blurs and lifts off the picture behind it, or `surface` (a
   *  dialog's card, a settings panel), where it does neither. Defaults to
   *  `artwork`; a member of a <ListRow.Group> is on the group's card whatever
   *  it says. */
  ground?: RowGround;
  /** `danger` for a row whose press leads to losing something: its label and its
   *  `icon` in red. Defaults to `neutral`. */
  tone?: RowTone;
  /** The accent on the edge of a row that is a card of its own, once it is the
   *  choice made. Nothing in a <ListRow.Group>, whose rows have no edge. */
  chosen?: boolean;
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

// Claims a selection only where the caller gave one, or every settings row is announced as one
// option among several. A row that does nothing is no button either.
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
  tone = 'neutral',
  chosen,
  chevron,
  children,
  style,
  ...control
}: Readonly<ListRowRootProps>) {
  const { pressable, lit, preferred, role } = traitsOf(control);
  const delegate = delegateOf(control.asChild, children);
  const shell = useRowShell({ size: askedSize, ground: askedGround });
  const { size, metrics, standalone, ground, member, frost } = shell;
  const { leading, content, trailing } = useRowContent(delegate.content, { icon, tone }, size);
  const lead = leading !== null;
  const vars = { size, standalone, ground, pressable, selected: lit, chosen, lead, tone };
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
        // A member of a group may not grow: the group clips it, and it would push the rule between
        // it and its neighbour.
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

const ListRow = { Root, Line: ListLine, Leading, Label, Hint, Trailing, Group: ListGroup };

export type { ListRowSize, RowGround, RowTone } from './list-row-variants';
export type { ListLineProps } from './list-line.component';
export type { ListRowRootProps };
export { ListRow, listRowVariants };
