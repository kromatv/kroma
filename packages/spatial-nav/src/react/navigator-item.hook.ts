import type { Direction } from '@kromatv/spatial-nav';
import { type Ref, useCallback, useRef } from 'react';
import type { View, ViewProps } from 'react-native';
import { activate } from './activate';
import { type PointerProps, useItemPointer } from './item-pointer';
import type { ItemState } from './node-registration.hook';
import { onScreen } from './on-screen';
import { setRef } from './set-ref';
import { type NodeHandle, type SpatialNodeAt, useSpatialNode } from './spatial-node.component';

const ACTIVATE = [{ name: 'activate' }] as const;
const SELECTED = { selected: true };
const UNSELECTED = { selected: false };
const NO_PROPS: ItemViewProps = {};

type ItemViewProps = ViewProps & PointerProps & { ref?: Ref<View> };

interface NavigatorItemOptions {
  /** This item's slot among its siblings, the same as a node's. */
  index?: number;
  /** Where a move into the parent lands, from wherever it comes: the selected
   *  tab of a tablist. */
  preferred?: boolean;
  /** Claims the focus as it mounts, as inside a `<DefaultFocus>`. */
  autoFocus?: boolean;
  onSelect?: () => void;
  onLongSelect?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Answers a press while this item holds the focus, before the navigator moves; true keeps it. */
  onKey?: (direction: Direction) => boolean;
  /** What the view wears after everything the hook puts there, so a caller's
   *  own role, label or handlers win. */
  viewProps?: ItemViewProps;
  ref?: Ref<NodeHandle>;
}

interface NavigatorItemAt {
  id: string;
  state: ItemState;
  /** Spread on the one view that draws the item. */
  view: ViewProps & { ref: Ref<View> };
}

const readAloud = (at: SpatialNodeAt, onSelect: (() => void) | undefined): ViewProps => ({
  accessible: true,
  accessibilityRole: 'button',
  accessibilityActions: ACTIVATE,
  onAccessibilityAction: () => activate(at, onSelect),
  accessibilityState: at.state.focused ? SELECTED : UNSELECTED,
});

/**
 * A node the navigator can land on, for a component that draws its own view
 * under `<NavigatorItemScope value={id}>`.
 * Throws with no `<NavigatorRoot>` above it, because a control that quietly
 * failed to register is one a remote can never reach.
 */
function useNavigatorItem({
  viewProps = NO_PROPS,
  ...node
}: Readonly<NavigatorItemOptions>): NavigatorItemAt {
  const box = useRef<View>(null);
  const at = useSpatialNode({
    ...node,
    focusable: true,
    watched: true,
    rect: () => onScreen(box.current),
  });
  const { ref: given, ...own } = viewProps;
  const attach = useCallback(
    (view: View | null) => {
      box.current = view;
      setRef(given, view);
    },
    [given],
  );
  const pointer = useItemPointer(at, own, node);

  const said = readAloud(at, node.onSelect);
  return { id: at.id, state: at.state, view: { ...said, ...own, ...pointer, ref: attach } };
}

export type { NavigatorItemAt, NavigatorItemOptions };
export { useNavigatorItem };
