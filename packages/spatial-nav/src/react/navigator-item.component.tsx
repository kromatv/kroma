import type { Direction } from '@kromatv/spatial-nav';
import { type ReactNode, type Ref, useMemo, useRef } from 'react';
import { type StyleProp, View, type ViewProps, type ViewStyle } from 'react-native';
import { activate } from './activate';
import { bothRefs } from './both-refs';
import { type PointerProps, useItemPointer } from './item-pointer';
import { ParentIdContext } from './navigator-context';
import type { ItemState } from './node-registration.hook';
import { onScreen } from './on-screen';
import { type NodeHandle, useSpatialNode } from './spatial-node.component';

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
function NavigatorItem({
  children,
  style,
  viewProps = NO_PROPS,
  ...node
}: Readonly<NavigatorItemProps>) {
  const view = useRef<View>(null);
  const at = useSpatialNode({
    ...node,
    focusable: true,
    watched: true,
    rect: () => onScreen(view.current),
  });
  const { ref: given, ...own } = viewProps;
  const attach = useMemo(() => bothRefs(view, given), [view, given]);
  const pointer = useItemPointer(at, own, node);

  return (
    <ParentIdContext.Provider value={at.id}>
      <View
        accessible
        accessibilityRole="button"
        accessibilityActions={ACTIVATE}
        onAccessibilityAction={() => activate(at, node.onSelect)}
        accessibilityState={at.state.focused ? SELECTED : UNSELECTED}
        style={style}
        {...own}
        {...pointer}
        ref={attach}
      >
        {typeof children === 'function' ? children(at.state) : children}
      </View>
    </ParentIdContext.Provider>
  );
}

export type { NavigatorItemProps };
export { NavigatorItem };
