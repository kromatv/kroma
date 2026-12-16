// <ListRow.Group>: rows sharing ONE card, hairlines between them, instead of
// a column of separate ones.
//
// The two shapes are not interchangeable: a standalone row is its own object
// (its own edge, its own lift, its own corners) and reads as a destination; a
// group reads as one list of related settings, which is why a phone's server
// picker and a settings screen want it. The group owns the surface, so its
// members drop theirs: see the `standalone` variant in ./list-row-variants.
// The lift is the one thing it does NOT take from the standalone row.

import {
  Children,
  createContext,
  isValidElement,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Frost } from '#ui/components/atoms/frost';
import { CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { MEMBER_INSET } from '#ui/lib/focus-ring/ring-scope';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';

interface ListGroupSlot {
  size: ControlSize;
}

const InGroup = createContext<ListGroupSlot | null>(null);

type Lead = (inset: number) => () => void;

const InMember = createContext<Lead | null>(null);

/** The group this row is a member of, or `null` when it stands alone. A member
 * must not draw a surface of its own, and takes the group's size. */
export function useListGroup(): ListGroupSlot | null {
  return useContext(InGroup);
}

/** Tells the group how far a member keeps its content from its edges, so the
 * hairline above it lines up with its leading media and its chevron rather
 * than with a text row's padding. `null` leaves the group's own inset. */
export function useMemberLead(inset: number | null): void {
  const lead = useContext(InMember);
  useLayoutEffect(() => (lead === null || inset === null ? undefined : lead(inset)), [lead, inset]);
}

interface MemberProps {
  ruled: boolean;
  inset: number;
  divider: number | undefined;
  onLead: ((at: number | null) => void) | undefined;
  children: ReactNode;
}

function Member({ ruled, inset, divider, onLead, children }: Readonly<MemberProps>) {
  const [own, setOwn] = useState<number | null>(null);
  const lead = useMemo<Lead>(
    () => (at) => {
      setOwn(at);
      onLead?.(at);
      return () => {
        setOwn(null);
        onLead?.(null);
      };
    },
    [onLead],
  );
  return (
    <InMember value={lead}>
      {ruled ? <Box h={1} mx={divider ?? own ?? inset} bg="border" /> : null}
      {children}
    </InMember>
  );
}

const HAIRLINE = 1;

/** Where a group reports how far its first row keeps its leading content from
 * the card's outer edge, so a title or a note set over or under the card can
 * line up with it; `null` once the group is gone. A group's own rows do not
 * see it. */
export const ListEdge = createContext<((inset: number | null) => void) | null>(null);

function useFirstLead(px: number): (at: number | null) => void {
  const report = useContext(ListEdge);
  const [first, setFirst] = useState<number | null>(null);
  const edge = HAIRLINE + MEMBER_INSET + (first ?? px);
  useLayoutEffect(() => {
    if (report === null) {
      return undefined;
    }
    report(edge);
    return () => report(null);
  }, [report, edge]);
  return setFirst;
}

interface ListGroupProps {
  children: ReactNode;
  /** The size members fall back to, defaulting to the app's
   *  (`KitProvider`). A member's own `size` still wins. */
  size?: ControlSize;
  /** Insets the hairlines from the card's edge, so they read as separators
   *  between rows rather than as full-width rules. Defaults to the members'
   *  own side padding, which a row leading with a glyph or media tightens. */
  divider?: number;
  style?: StyleProp<ViewStyle>;
}

function ListGroup({ children, size, divider, style }: Readonly<ListGroupProps>) {
  const entryDefaults = useEntryDefaults();
  const shell = size ?? entryDefaults.size;
  const metrics = CONTROL[shell];
  const items = Children.toArray(children);
  const slot = useMemo(() => ({ size: shell }), [shell]);
  const onFirstLead = useFirstLead(metrics.px);
  return (
    <Frost>
      <Box
        w="100%"
        p={MEMBER_INSET}
        radius={metrics.radius}
        border="border"
        bg={metrics.bg}
        overflow="hidden"
        style={style}
      >
        <RingScope placement="inside" corner={metrics.radius}>
          <ListEdge value={null}>
            <InGroup value={slot}>
              {items.map((child, index) => (
                <Member
                  key={memberKey(child, index)}
                  ruled={index > 0}
                  inset={metrics.px}
                  divider={divider}
                  onLead={index === 0 ? onFirstLead : undefined}
                >
                  {child}
                </Member>
              ))}
            </InGroup>
          </ListEdge>
        </RingScope>
      </Box>
    </Frost>
  );
}

// A child's own key where it has one, so reordering the list does not remount
// every row; its index otherwise.
function memberKey(child: ReactNode, index: number): string {
  return isValidElement(child) && child.key != null ? String(child.key) : `row-${index}`;
}

export type { ListGroupProps, ListGroupSlot };
export { ListGroup };
