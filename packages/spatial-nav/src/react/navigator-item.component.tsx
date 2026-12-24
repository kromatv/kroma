import type { Direction } from '@kromatv/spatial-nav';
import { type ReactNode, type Ref, type RefObject, useMemo, useRef } from 'react';
import { type StyleProp, View, type ViewProps, type ViewStyle } from 'react-native';
import { bothRefs } from './both-refs';
import { type ItemActions, type PointerProps, useItemPointer } from './item-pointer.hook';
import { useNodeHost } from './navigator-context';
import type { ItemState } from './node-registration.hook';
import { onScreen } from './on-screen';
import { type NodeHandle, SpatialNode } from './spatial-node.component';

const ACTIVATE = [{ name: 'activate' }] as const;
const SELECTED = { selected: true };
const UNSELECTED = { selected: false };
const NO_PROPS: NonNullable<NavigatorItemProps['viewProps']> = {};

interface NavigatorItemProps {
  children: ReactNode | ((state: ItemState) => ReactNode);
  /** This item's slot among its siblings, the same as a node's. */
  index?: number;
  /** Where a move into the parent lands, from wherever it comes: the selected
   *  tab of a tablist. */
  preferred?: boolean;
  onSelect?: () => void;
  onLongSelect?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Answers a press while this item holds the focus, before the navigator moves; true keeps it. */
  onKey?: (direction: Direction) => boolean;
  style?: StyleProp<ViewStyle>;
  /** Spread onto the inner view, after everything this component puts there,
   *  so a caller's own role, label or handlers win. */
  viewProps?: ViewProps & PointerProps & { ref?: Ref<View> };
  ref?: Ref<NodeHandle>;
}

/**
 * The one thing that takes the focus: a node the navigator can land on, and the
 * view it draws. Throws with no `<NavigatorRoot>` above it, because a control
 * that quietly failed to register is one a remote can never reach.
 */
function NavigatorItem({ children, style, viewProps, ...node }: Readonly<NavigatorItemProps>) {
  const view = useRef<View>(null);
  return (
    <SpatialNode {...node} focusable rect={() => onScreen(view.current)}>
      {(state) => (
        <ItemView
          view={view}
          state={state}
          style={style}
          viewProps={viewProps}
          onSelect={node.onSelect}
          onLongSelect={node.onLongSelect}
        >
          {children}
        </ItemView>
      )}
    </SpatialNode>
  );
}

interface ItemViewProps extends ItemActions {
  children: NavigatorItemProps['children'];
  view: RefObject<View | null>;
  state: ItemState;
  style: StyleProp<ViewStyle>;
  viewProps: NavigatorItemProps['viewProps'];
}

function ItemView({
  children,
  view,
  state,
  style,
  viewProps = NO_PROPS,
  onSelect,
  onLongSelect,
}: Readonly<ItemViewProps>) {
  const { host, parentId: id } = useNodeHost();
  const { ref: given, ...own } = viewProps;
  const attach = useMemo(() => bothRefs(view, given), [view, given]);
  const pointer = useItemPointer(own, { onSelect, onLongSelect });

  // The navigator's focus is not the platform's, so a screen reader activating
  // an item the ring is not on has to move the ring before it acts.
  const activate = () => {
    if (host.navigator.focusedId === id) {
      onSelect?.();
    } else {
      host.requestFocus(id);
    }
  };

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityActions={ACTIVATE}
      onAccessibilityAction={activate}
      accessibilityState={state.focused ? SELECTED : UNSELECTED}
      style={style}
      {...own}
      {...pointer}
      ref={attach}
    >
      {typeof children === 'function' ? children(state) : children}
    </View>
  );
}

export type { NavigatorItemProps };
export { NavigatorItem };
