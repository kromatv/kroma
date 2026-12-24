import type { Direction, NodeConfig, Orientation, Rect } from '@kromatv/spatial-nav';
import { type RefObject, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigator, useNodeHost } from './navigator-context';
import { useResumeFocus } from './resume-focus.hook';

interface NodeState {
  active: boolean;
}

interface ItemState extends NodeState {
  focused: boolean;
}

interface NodeProps {
  focusable?: boolean;
  orientation?: Orientation;
  alignInGrid?: boolean;
  rightToLeft?: boolean;
  spatial?: boolean;
  /** Where the node shows on screen, asked when a move has to choose by place. */
  rect?: () => Rect | null;
  /** Where a move into the parent lands: see `NodeConfig.preferred`. */
  preferred?: boolean;
  /** Takes the focus back where it last was inside this node when the node
   *  registers again, after an `<Activity>` hid it. */
  resumes?: boolean;
  index?: number;
  onFocus?: () => void;
  onBlur?: () => void;
  onSelect?: () => void;
  onLongSelect?: () => void;
  onActive?: () => void;
  onInactive?: () => void;
  onKey?: (direction: Direction) => boolean;
}

interface WatchedProps extends NodeProps {
  /** Whether anything draws the state. A node nobody watches never re-renders for it. */
  watched: boolean;
}

interface StateSetters {
  setFocused: (focused: boolean) => void;
  setActive: (active: boolean) => void;
}

type Latest = Readonly<RefObject<WatchedProps>>;

function placeFrom(latest: Latest): NodeConfig {
  return {
    rect: () => latest.current.rect?.() ?? null,
    preferred: () => latest.current.preferred === true,
  };
}

function pressesFrom(latest: Latest): NodeConfig {
  return {
    onSelect: () => latest.current.onSelect?.(),
    holds: () => latest.current.onLongSelect !== undefined,
    onLongSelect: () => latest.current.onLongSelect?.(),
    onKey: (direction) => latest.current.onKey?.(direction) === true,
  };
}

function changesFrom(latest: Latest, { setFocused, setActive }: StateSetters): NodeConfig {
  const draw = (change: () => void) => {
    if (latest.current.watched) {
      change();
    }
  };
  return {
    onFocus: () => {
      latest.current.onFocus?.();
      draw(() => setFocused(true));
    },
    onBlur: () => {
      latest.current.onBlur?.();
      draw(() => setFocused(false));
    },
    onActive: () => {
      latest.current.onActive?.();
      draw(() => setActive(true));
    },
    onInactive: () => {
      latest.current.onInactive?.();
      draw(() => setActive(false));
    },
  };
}

function useShape({
  focusable = false,
  orientation = 'vertical',
  alignInGrid = false,
  rightToLeft = false,
  spatial = false,
  index,
}: NodeProps) {
  return useMemo(
    () => ({ focusable, orientation, alignInGrid, rightToLeft, spatial, index }),
    [focusable, orientation, alignInGrid, rightToLeft, spatial, index],
  );
}

const answersFrom = (latest: Latest): NodeConfig => ({
  ...placeFrom(latest),
  ...pressesFrom(latest),
});

/** Registers a node under the one above it for as long as it is mounted. A
 *  registration is immutable, so what it hands the navigator reads the latest
 *  props rather than the ones this node mounted with. */
function useNodeRegistration(props: WatchedProps): { id: string; state: ItemState } {
  const navigator = useNavigator();
  const { parentId } = useNodeHost();
  const id = `${parentId}${useId()}`;
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(false);
  const shape = useShape(props);
  const { onFocusInside, resume } = useResumeFocus({ resumes: props.resumes === true });

  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const changes = changesFrom(latest, { setFocused, setActive });
    const place = { ...shape, parent: parentId, onFocusInside };
    resume(id);
    navigator.registerNode(id, { ...place, ...answersFrom(latest), ...changes });
    return () => navigator.unregisterNode(id);
  }, [navigator, id, parentId, shape, onFocusInside, resume]);

  return { id, state: { focused, active } };
}

export type { ItemState, NodeProps, NodeState };
export { useNodeRegistration };
