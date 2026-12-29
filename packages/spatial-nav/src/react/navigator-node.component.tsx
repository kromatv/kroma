import type { Direction, Orientation } from '@kromatv/spatial-nav';
import type { ReactNode, Ref } from 'react';
import { useNavigatorHost } from './navigator-context';
import type { NodeState } from './node-registration.hook';
import { type NodeHandle, SpatialNode } from './spatial-node.component';

const INERT: NodeState = { active: false };

interface NavigatorNodeProps {
  children: ReactNode | ((state: NodeState) => ReactNode);
  orientation?: Orientation;
  alignInGrid?: boolean;
  /** A horizontal node laid out right to left, so Left walks forward through
   *  it: true under a layout that runs right to left. */
  rightToLeft?: boolean;
  /** A move across this container's children lands on the control nearest on
   *  screen to the one it leaves, instead of the one the next child was last
   *  left on: the rows of a page, whose rails scroll each on their own. */
  spatial?: boolean;
  /** This node's slot among its siblings. Omitted, it takes the one after the
   *  highest declared so far, so a tile that remounts at the head of a sliding
   *  window keeps its place only if it says where that is. */
  index?: number;
  /** Where a move into the parent lands, from wherever it comes: the list beside its own index. */
  preferred?: boolean;
  /** Takes the focus back where it last was inside this node when an
   *  `<Activity>` shows it again. */
  resumes?: boolean;
  onActive?: () => void;
  onInactive?: () => void;
  /** Answers a press while the focus is inside this node, before the navigator moves; true keeps it. */
  onKey?: (direction: Direction) => boolean;
  ref?: Ref<NodeHandle>;
}

/**
 * A container: it groups the nodes under it and holds no focus of its own. It
 * has no `onFocus` on purpose, since a container that asks for one becomes a
 * focusable nothing can focus and the remote dies on it. `onActive` is the
 * question it can answer: the focus is somewhere inside me.
 *
 * With no `<NavigatorRoot>` above it, it renders its children and registers
 * nothing, so a screen holding one is still a screen on a phone.
 */
function NavigatorNode({ children, ...node }: Readonly<NavigatorNodeProps>) {
  const host = useNavigatorHost();
  if (!host) {
    return <>{typeof children === 'function' ? children(INERT) : children}</>;
  }
  return <SpatialNode {...node}>{children}</SpatialNode>;
}

export type { NavigatorNodeProps };
export { NavigatorNode };
