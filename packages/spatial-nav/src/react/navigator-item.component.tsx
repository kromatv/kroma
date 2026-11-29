import type { Direction, Rect } from '@kromatv/spatial-nav';
import { type ReactNode, type Ref, type RefObject, useMemo, useRef } from 'react';
import {
  Platform,
  type PointerEvent,
  type StyleProp,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { bothRefs } from './both-refs';
import { useNodeHost } from './navigator-context';
import { usePointerDevice } from './pointer-device';
import { usePointerHold } from './pointer-hold.hook';
import { type ItemState, type NodeHandle, SpatialNode } from './spatial-node.component';

const WEB = Platform.OS === 'web';
const ACTIVATE = [{ name: 'activate' }] as const;
const SELECTED = { selected: true };
const UNSELECTED = { selected: false };

interface InDocument {
  getBoundingClientRect?: () => { left: number; top: number; width: number; height: number };
}

function onScreen(view: View | null): Rect | null {
  if (view === null) {
    return null;
  }
  // A browser says where an element is at once, where react-native-web's
  // `measureInWindow` answers a tick too late for the move that asked.
  const box = (view as InDocument).getBoundingClientRect?.();
  if (box) {
    return { x: box.left, y: box.top, width: box.width, height: box.height };
  }
  // Fabric answers before `measureInWindow` returns; a platform that answers
  // later leaves the rect unknown, and the navigator to its own order.
  const found: { rect: Rect | null } = { rect: null };
  view.measureInWindow((x, y, width, height) => {
    found.rect = { x, y, width, height };
  });
  return found.rect;
}

interface PointerProps {
  onMouseEnter?: () => void;
  onClick?: () => void;
  onPointerDown?: (event: PointerEvent) => void;
  onPointerUp?: (event: PointerEvent) => void;
  onPointerCancel?: (event: PointerEvent) => void;
  onPointerLeave?: (event: PointerEvent) => void;
}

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
  viewProps?: ViewProps & PointerProps;
  ref?: Ref<NodeHandle>;
}

/**
 * The one thing that takes the focus: a node the navigator can land on, and the
 * view it draws. Throws with no `<NavigatorRoot>` above it, because a control
 * that quietly failed to register is one a remote can never reach.
 */
function NavigatorItem({
  children,
  index,
  preferred,
  onSelect,
  onLongSelect,
  onFocus,
  onBlur,
  onKey,
  style,
  viewProps,
  ref,
}: Readonly<NavigatorItemProps>) {
  const view = useRef<View>(null);
  return (
    <SpatialNode
      focusable
      rect={() => onScreen(view.current)}
      preferred={preferred}
      index={index}
      onSelect={onSelect}
      onLongSelect={onLongSelect}
      onFocus={onFocus}
      onBlur={onBlur}
      onKey={onKey}
      ref={ref}
    >
      {(state) => (
        <ItemView
          view={view}
          state={state}
          style={style}
          viewProps={viewProps}
          onSelect={onSelect}
          onLongSelect={onLongSelect}
        >
          {children}
        </ItemView>
      )}
    </SpatialNode>
  );
}

interface ItemViewProps {
  children: NavigatorItemProps['children'];
  view: RefObject<View | null>;
  state: ItemState;
  style: StyleProp<ViewStyle>;
  viewProps: NavigatorItemProps['viewProps'];
  onSelect: (() => void) | undefined;
  onLongSelect: (() => void) | undefined;
}

function ItemView({
  children,
  view,
  state,
  style,
  viewProps,
  onSelect,
  onLongSelect,
}: Readonly<ItemViewProps>) {
  const { host, parentId: id } = useNodeHost();
  const device = usePointerDevice();
  const hold = usePointerHold(
    onLongSelect
      ? () => {
          host.requestFocus(id);
          onLongSelect();
        }
      : undefined,
  );

  // The navigator's focus is not the platform's, so a screen reader activating
  // an item the ring is not on has to move the ring before it acts.
  const activate = () => {
    if (host.navigator.focusedId === id) {
      onSelect?.();
    } else {
      host.requestFocus(id);
    }
  };

  const { ref: given, ...rest } = (viewProps ?? {}) as ViewProps &
    PointerProps & { ref?: Ref<View> };
  const attach = useMemo(() => bothRefs(view, given), [view, given]);

  const pointer: PointerProps | null = WEB
    ? {
        onMouseEnter: () => {
          viewProps?.onMouseEnter?.();
          if (device.current === 'pointer') {
            host.requestFocus(id);
          }
        },
        onClick: () => {
          if (!hold.tookClick()) {
            onSelect?.();
          }
        },
        ...(onLongSelect ? holdHandlers(hold, viewProps) : null),
      }
    : null;

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityActions={ACTIVATE}
      onAccessibilityAction={activate}
      accessibilityState={state.focused ? SELECTED : UNSELECTED}
      style={style}
      {...rest}
      {...pointer}
      ref={attach}
    >
      {typeof children === 'function' ? children(state) : children}
    </View>
  );
}

function holdHandlers(
  hold: ReturnType<typeof usePointerHold>,
  viewProps: NavigatorItemProps['viewProps'],
): PointerProps {
  const ended =
    (own: ((event: PointerEvent) => void) | undefined) =>
    (event: PointerEvent): void => {
      own?.(event);
      hold.end();
    };
  return {
    onPointerDown: (event) => {
      viewProps?.onPointerDown?.(event);
      hold.down(event);
    },
    onPointerUp: ended(viewProps?.onPointerUp),
    onPointerCancel: ended(viewProps?.onPointerCancel),
    onPointerLeave: ended(viewProps?.onPointerLeave),
  };
}

export type { NavigatorItemProps };
export { NavigatorItem };
