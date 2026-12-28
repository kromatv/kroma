import {
  Children,
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Frost } from '#ui/components/atoms/frost';
import { useBreakpoint } from '#ui/core';
import { CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { MEMBER_INSET } from '#ui/lib/focus-ring/ring-scope';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import { childKey } from '#ui/lib/parts/parts';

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

/** The size a row or its group settles on: the one asked for, the group's, then
 *  the app's. On a phone's width it is never under `md`, whoever asked. */
export function useRowSize(asked?: ControlSize): ControlSize {
  const group = useListGroup();
  const defaults = useEntryDefaults();
  const phone = useBreakpoint() === 'base';
  const size = asked ?? group?.size ?? defaults.size;
  return phone && size === 'sm' ? 'md' : size;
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
  children: ReactNode;
}

function Member({ ruled, inset, divider, children }: Readonly<MemberProps>) {
  const [own, setOwn] = useState<number | null>(null);
  const lead = useMemo<Lead>(
    () => (at) => {
      setOwn(at);
      return () => setOwn(null);
    },
    [],
  );
  return (
    <InMember value={lead}>
      {ruled ? <Box h={1} mx={divider ?? own ?? inset} bg="border" /> : null}
      {children}
    </InMember>
  );
}

interface ListGroupProps {
  children: ReactNode;
  /** The size members fall back to, defaulting to the app's
   *  (`KitProvider`). A member's own `size` still wins. A phone's width draws
   *  `sm` as `md`. */
  size?: ControlSize;
  /** Insets the hairlines from the card's edge, so they read as separators
   *  between rows rather than as full-width rules. Defaults to the members'
   *  own side padding, which a row leading with a glyph or media tightens. */
  divider?: number;
  style?: StyleProp<ViewStyle>;
}

function ListGroup({ children, size, divider, style }: Readonly<ListGroupProps>) {
  const shell = useRowSize(size);
  const metrics = CONTROL[shell];
  const items = Children.toArray(children);
  const slot = useMemo(() => ({ size: shell }), [shell]);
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
          <InGroup value={slot}>
            {items.map((child, index) => (
              <Member
                key={childKey(child, index)}
                ruled={index > 0}
                inset={metrics.px}
                divider={divider}
              >
                {child}
              </Member>
            ))}
          </InGroup>
        </RingScope>
      </Box>
    </Frost>
  );
}

export type { ListGroupProps, ListGroupSlot };
export { ListGroup };
