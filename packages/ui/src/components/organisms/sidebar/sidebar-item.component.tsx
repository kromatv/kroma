import { type ReactNode, type Ref, useCallback, useContext, useEffect, useRef } from 'react';
import type { StyleProp, View, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { type Delegate, delegateOf, Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { Tooltip } from '#ui/components/molecules/tooltip';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { FocusRegion } from '#ui/lib/focus-scope.component';
import { nameOf } from '#ui/lib/name-of';
import { sortParts } from '#ui/lib/parts';
import { PageScrollContext } from '#ui/lib/reveal-contexts';
import { setRef } from '#ui/lib/slot.component';
import {
  FoldContext,
  foldOf,
  ItemContext,
  useSidebarAside,
  useSidebarRoot,
} from './sidebar-context';
import { Actions, Leading, Trailing } from './sidebar-faces.component';
import {
  RAIL_LINES,
  type SidebarFold,
  type SidebarRowSlots,
  sidebarRowVariants,
} from './sidebar-variants';

interface SidebarItemProps {
  /** The glyph at the head of the row, and what the row shows while the
   *  sidebar is folded to its icons. */
  icon?: IconName;
  /** Names the row and draws nothing; defaults to its plain text. Folded to
   *  icons, it is the tooltip as well. */
  label?: string;
  /** The row for the page being shown: announced as the current page, painted
   *  in the accent, scrolled into view, and where a D-pad entering the sidebar
   *  lands. */
  current?: boolean;
  /** What a press does. In the sheet a narrow room opens, it closes the sheet
   *  as well. */
  onPress?: () => void;
  /** A destination outside the app: an `<a href>` on the browser targets. */
  href?: string;
  /** Renders onto the one element `children` names, a router's link, whose own
   *  children are then the row's faces. A D-pad still runs `onPress`. */
  asChild?: boolean;
  disabled?: boolean;
  /** Given, the row opens something, as a <Menu.Trigger>'s `bind` hands it: it
   *  announces as a button and keeps the sheet open. */
  expanded?: boolean;
  ref?: Ref<View>;
  /** The row's faces: a <Sidebar.Leading>, <Sidebar.Label>, <Sidebar.Hint>
   *  and <Sidebar.Trailing>, or its name in plain text. A DIRECT
   *  <Sidebar.Actions> is set beside the row rather than in it. */
  children?: ReactNode;
}

interface RowProps extends SidebarItemProps {
  chevron?: ReactNode;
  open: boolean;
  closesSheet: boolean;
}

const sDefinition = styles({
  line: { row: true, align: 'center', gap: 2 },
  grow: { flex: 1, minW: 0 },
});

function middleOf(middle: readonly ReactNode[], slots: SidebarRowSlots, lines: number): ReactNode {
  const [only] = middle;
  if (middle.length === 1 && typeof only === 'string') {
    return (
      <Text style={slots.label} lines={lines}>
        {only}
      </Text>
    );
  }
  return middle;
}

interface FacesProps {
  icon: IconName | undefined;
  faces: ReactNode;
  slots: SidebarRowSlots;
}

interface RestProps {
  middle: readonly ReactNode[];
  trailing: ReactNode;
  slots: SidebarRowSlots;
}

function Rest({ middle, trailing, slots }: Readonly<RestProps>) {
  const { icons, rail } = useSidebarAside('Item');
  if (rail) {
    return (
      <Box w="100%" align="center">
        {middleOf(middle, slots, RAIL_LINES)}
      </Box>
    );
  }
  if (icons) {
    return null;
  }
  return (
    <>
      <Box flex minW={0}>
        {middleOf(middle, slots, 1)}
      </Box>
      {trailing}
    </>
  );
}

function Faces({ icon, faces, slots }: Readonly<FacesProps>) {
  const [leading, trailing, middle] = sortParts(faces, Leading, Trailing);
  return (
    <>
      {icon ? <Icon name={icon} {...slots.icon} /> : null}
      {leading}
      <Rest middle={middle} trailing={trailing} slots={slots} />
    </>
  );
}

function usePress({ onPress, closesSheet }: Pick<RowProps, 'onPress' | 'closesSheet'>) {
  const { setSheetOpen } = useSidebarRoot('Item');
  const { sheet } = useSidebarAside('Item');
  return function press() {
    onPress?.();
    if (sheet && closesSheet) {
      setSheetOpen(false, 'item');
    }
  };
}

function Tipped({ name, children }: Readonly<{ name: string | undefined; children: ReactNode }>) {
  const { side } = useSidebarRoot('Item');
  if (name === undefined) {
    return children;
  }
  return (
    <Tooltip label={name} side={side === 'start' ? 'end' : 'start'}>
      {children}
    </Tooltip>
  );
}

interface ControlProps extends Omit<RowProps, 'children'> {
  delegate: Delegate;
  faces: ReactNode;
  name: string | undefined;
  style: StyleProp<ViewStyle>;
}

function useShownWhileCurrent({ current, ref }: Pick<SidebarItemProps, 'current' | 'ref'>) {
  const reveal = useContext(PageScrollContext);
  const self = useRef<View>(null);
  useEffect(() => {
    if (current) {
      reveal?.(self);
    }
  }, [current, reveal]);
  return useCallback(
    (view: View | null) => {
      self.current = view;
      setRef(ref, view);
    },
    [ref],
  );
}

function Control({ delegate, faces, name, ...row }: Readonly<ControlProps>) {
  const { size } = useSidebarRoot('Item');
  const aside = useSidebarAside('Item');
  const { icon, current = false, expanded, open, chevron, closesSheet, onPress, ...host } = row;
  const press = usePress({ onPress, closesSheet });
  const folded = useContext(FoldContext);
  return (
    <Focusable
      {...host}
      role={expanded === undefined ? 'link' : 'button'}
      label={name}
      current={current ? 'page' : undefined}
      preferred={current && !folded}
      expanded={expanded}
      onPress={press}
      sv={sidebarRowVariants}
      vars={{ size, fold: foldOf(aside), open, current }}
    >
      {(state) =>
        delegate.wrap(
          <ItemContext value={state.slots}>
            <Faces icon={icon} faces={faces} slots={state.slots} />
            {aside.icons ? null : chevron}
          </ItemContext>,
        )
      }
    </Focusable>
  );
}

type Placement = 'alone' | 'tipped' | 'beside';

function placementOf(fold: SidebarFold, actions: readonly ReactNode[]): Placement {
  if (fold === 'none') {
    return actions.length > 0 ? 'beside' : 'alone';
  }
  return fold === 'icons' ? 'tipped' : 'alone';
}

interface PlacedProps {
  placement: Placement;
  name: string | undefined;
  actions: readonly ReactNode[];
  children: ReactNode;
}

function Placed({ placement, name, actions, children }: Readonly<PlacedProps>) {
  const s = useStyles(sDefinition);
  if (placement === 'tipped') {
    return <Tipped name={name}>{children}</Tipped>;
  }
  if (placement === 'alone') {
    return children;
  }
  return (
    <FocusRegion style={s.line}>
      {children}
      {actions}
    </FocusRegion>
  );
}

function Row({ children, label, ...row }: Readonly<RowProps>) {
  const s = useStyles(sDefinition);
  const delegate = delegateOf(row.asChild, children);
  const [actions, faces] = sortParts(delegate.content, Actions);
  const name = label ?? nameOf(faces);
  const placement = placementOf(foldOf(useSidebarAside('Item')), actions);
  const ref = useShownWhileCurrent(row);
  return (
    <Placed placement={placement} name={name} actions={actions}>
      <Control
        {...row}
        ref={ref}
        delegate={delegate}
        faces={faces}
        name={name}
        style={placement === 'beside' ? s.grow : undefined}
      />
    </Placed>
  );
}

/** One entry of the sidebar: the whole row is the control, one D-pad stop and
 *  a pointer's whole hit area, whatever faces it draws. */
function Item({ expanded, ...props }: Readonly<SidebarItemProps>) {
  return (
    <Row
      {...props}
      expanded={expanded}
      open={expanded === true}
      closesSheet={expanded === undefined}
    />
  );
}

export type { SidebarItemProps };
export { Item, Row };
