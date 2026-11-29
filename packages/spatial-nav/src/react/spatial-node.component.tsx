import type { Direction, Orientation, Rect } from '@kromatv/spatial-nav';
import {
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { useDefaultFocus } from './default-focus.component';
import { ParentIdContext, useNodeHost } from './navigator-context';

interface NodeState {
  active: boolean;
}

interface ItemState extends NodeState {
  focused: boolean;
}

interface NodeHandle {
  focus: () => void;
}

interface SpatialNodeProps {
  children: ReactNode | ((state: ItemState) => ReactNode);
  focusable?: boolean;
  orientation?: Orientation;
  alignInGrid?: boolean;
  rightToLeft?: boolean;
  spatial?: boolean;
  /** Where the node shows on screen, asked when a move has to choose by place. */
  rect?: () => Rect | null;
  /** Where a move into the parent lands: see `NodeConfig.preferred`. */
  preferred?: boolean;
  index?: number;
  onFocus?: () => void;
  onBlur?: () => void;
  onSelect?: () => void;
  onLongSelect?: () => void;
  onActive?: () => void;
  onInactive?: () => void;
  onKey?: (direction: Direction) => boolean;
  ref?: Ref<NodeHandle>;
}

function SpatialNode({
  children,
  focusable = false,
  orientation = 'vertical',
  alignInGrid = false,
  rightToLeft = false,
  spatial = false,
  rect,
  preferred = false,
  index,
  onFocus,
  onBlur,
  onSelect,
  onLongSelect,
  onActive,
  onInactive,
  onKey,
  ref,
}: Readonly<SpatialNodeProps>) {
  const { host, parentId } = useNodeHost();
  const id = `${parentId}${useId()}`;
  const wantsFocus = useDefaultFocus();
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(false);

  // A registration is immutable, so what it hands the navigator reads the
  // latest props rather than the ones this node mounted with.
  const latest = useRef({
    onFocus,
    onBlur,
    onSelect,
    onLongSelect,
    onActive,
    onInactive,
    onKey,
    rect,
    preferred,
    watched: false,
  });
  useEffect(() => {
    latest.current = {
      onFocus,
      onBlur,
      onSelect,
      onLongSelect,
      onActive,
      onInactive,
      onKey,
      rect,
      preferred,
      watched: typeof children === 'function',
    };
  });

  useImperativeHandle(ref, () => ({ focus: () => host.requestFocus(id) }), [host, id]);

  const { navigator } = host;
  useEffect(() => {
    navigator.registerNode(id, {
      parent: parentId,
      focusable,
      orientation,
      alignInGrid,
      rightToLeft,
      spatial,
      rect: () => latest.current.rect?.() ?? null,
      preferred: () => latest.current.preferred,
      index,
      onFocus: () => {
        latest.current.onFocus?.();
        if (latest.current.watched) {
          setFocused(true);
        }
      },
      onBlur: () => {
        latest.current.onBlur?.();
        if (latest.current.watched) {
          setFocused(false);
        }
      },
      onSelect: () => latest.current.onSelect?.(),
      holds: () => latest.current.onLongSelect !== undefined,
      onLongSelect: () => latest.current.onLongSelect?.(),
      onKey: (direction) => latest.current.onKey?.(direction) === true,
      onActive: () => {
        latest.current.onActive?.();
        if (latest.current.watched) {
          setActive(true);
        }
      },
      onInactive: () => {
        latest.current.onInactive?.();
        if (latest.current.watched) {
          setActive(false);
        }
      },
    });
    return () => navigator.unregisterNode(id);
  }, [navigator, id, parentId, focusable, orientation, alignInGrid, rightToLeft, spatial, index]);

  useEffect(() => {
    if (focusable && wantsFocus) {
      host.claimFocus(id);
    }
  }, [host, id, focusable, wantsFocus]);

  return (
    <ParentIdContext.Provider value={id}>
      {typeof children === 'function' ? children({ focused, active }) : children}
    </ParentIdContext.Provider>
  );
}

export type { ItemState, NodeHandle, NodeState, SpatialNodeProps };
export { SpatialNode };
