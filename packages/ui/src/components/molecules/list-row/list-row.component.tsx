import { type StyleScope, sharedStyle, useStyleScope } from '#ui/core';
// <ListRow>: one focusable row of a menu or a settings list.
//
// Yoga has no `order` and there is no `:has()` selector, so the Root sorts its
// direct children into the head, middle and tail slots once and publishes what
// it learned through context - the same shape <InputGroup> takes.

import { Children, isValidElement, type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import {
  delegateOf,
  Focusable,
  type FocusableProps,
  type FocusCurrent,
} from '#ui/components/atoms/focusable';
import { useFrostCoat } from '#ui/components/atoms/frost';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { IconWell, type IconWellSize } from '#ui/components/atoms/icon-well';
import {
  CONTROL,
  type ControlSize,
  controlRadius,
  useEntryDefaults,
} from '#ui/lib/field/field-shell';
import type { Radius } from '#ui/core/tokens/layout';
import { nameOf } from '#ui/lib/a11y/name-of';
import { sortParts } from '#ui/lib/parts/parts';
import { useRingScope } from '#ui/lib/focus-ring/ring-scope';
import { ListGroup, useListGroup, useMemberLead } from './list-group.component';
import { ListRowContext } from './list-row-context';
import { Hint, Label, Leading, Trailing } from './list-row-parts.component';
import { leadInset, listRowVariants, type RowGround } from './list-row-variants';

// The well has two steps to the shell's three, and a phone's row takes the
// pointer-sized one.
const WELL: Record<ControlSize, IconWellSize> = { sm: 'sm', md: 'sm', tv: 'tv' };

const memberShape = (radius: Radius, scope: StyleScope) =>
  sharedStyle(`list-row:member:${radius}`, { radius }, scope);

function useMemberShape(group: ReturnType<typeof useListGroup>, scope: StyleScope) {
  const corner = useRingScope()?.corner;
  return group === null || corner === undefined ? null : memberShape(corner, scope);
}

interface Sorted {
  leading: ReactNode[];
  content: ReactNode[];
  trailing: ReactNode[];
}

// An end slot that renders nothing does not claim its slot: a caller writing
// `<ListRow.Leading>{maybe}</ListRow.Leading>` for a value that turned out
// undefined gets the `icon` sugar back, rather than a row with a hole in it.
function filled(child: ReactNode): boolean {
  if (!isValidElement(child)) {
    return false;
  }
  return Children.toArray((child.props as { children?: ReactNode }).children).length > 0;
}

function sort(children: ReactNode): Sorted {
  const [leading, trailing, content] = sortParts(children, Leading, Trailing);
  return { leading: leading.filter(filled), content, trailing: trailing.filter(filled) };
}

function iconWell(name: IconName | undefined, size: ControlSize): ReactNode {
  if (name === undefined) {
    return null;
  }
  return (
    <Leading>
      <IconWell name={name} size={WELL[size]} />
    </Leading>
  );
}

function useLeadingInset(leading: ReactNode, size: ControlSize): boolean {
  const lead = leading !== null;
  useMemberLead(lead ? leadInset(size) : null);
  return lead;
}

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
   *  after a trailing value, a size or a count, on a row that still leads on. */
  chevron?: boolean;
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

interface Marks {
  selected?: boolean;
  current?: FocusCurrent;
  preferred?: boolean;
}

function shownMark({ selected, current, preferred }: Readonly<Marks>) {
  const shown = current !== undefined;
  return { lit: selected ?? shown, preferred: preferred ?? shown };
}

function Root({
  icon,
  label,
  size,
  ground: asked = 'artwork',
  chevron: wantsChevron,
  asChild = false,
  children,
  onPress,
  href,
  role,
  selected,
  current,
  style,
  ...focusProps
}: Readonly<ListRowRootProps>) {
  const scope = useStyleScope();

  const entryDefaults = useEntryDefaults();
  const delegate = delegateOf(asChild, children);
  const group = useListGroup();
  const standalone = group === null;
  const member = useMemberShape(group, scope);
  const ground = standalone ? asked : 'surface';
  const shell = size ?? group?.size ?? entryDefaults.size;
  const metrics = CONTROL[shell];
  const frost = useFrostCoat(
    { borderRadius: controlRadius(metrics, scope) },
    { on: ground === 'artwork' },
  );
  const pressable = onPress !== undefined || asChild;

  const parts = delegate.content;
  const at = useMemo(() => sort(parts), [parts]);
  // The row only CLAIMS a selection where the caller gave it one: a plain
  // settings row that announced `selected: false` would be reported as one
  // option among several by every screen reader that walked it.
  const { lit, preferred } = shownMark({ selected, current, preferred: focusProps.preferred });
  const leading = at.leading.length > 0 ? at.leading : iconWell(icon, shell);
  const lead = useLeadingInset(leading, shell);
  const vars = { size: shell, standalone, ground, pressable, selected: lit, lead };
  const slots = listRowVariants(vars);
  const ctx = useMemo(() => ({ size: shell, metrics, slots }), [shell, metrics, slots]);

  const chevron = wantsChevron ?? (pressable && at.trailing.length === 0);

  return (
    <ListRowContext value={ctx}>
      <Focusable
        {...focusProps}
        asChild={asChild}
        onPress={onPress}
        href={href}
        // A row that does nothing is not a button. Left to the default it would
        // announce as one and then refuse to activate.
        role={role ?? (pressable || href !== undefined ? undefined : 'none')}
        selected={selected}
        current={current}
        preferred={preferred}
        label={label ?? nameOf(at.content)}
        // A row of its own may grow a little; a member of a group may not. The
        // group is one card and the row is flush with the edge that clips it, so
        // a member that scales pushes past that edge and shoves the rule between
        // it and its neighbour. The wash and the ring say the same thing without
        // moving anything.
        focusScale={standalone ? 1.02 : 1}
        sv={listRowVariants}
        vars={vars}
        style={[frost.style, member, style]}
      >
        {(state) =>
          delegate.wrap(
            <>
              {frost.layer}
              {leading}
              {/* minW 0: without it a long label pushes the trailing slot off the
                  row instead of ellipsing, which is the one thing a row of a
                  settings list must never do. */}
              <Box flex minW={0} gap={2}>
                {at.content}
              </Box>
              {at.trailing}
              {chevron ? <Icon name="chevron-right" {...state.slots.chevron} /> : null}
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
