import { type ReactNode, type Ref, useEffect, useImperativeHandle } from 'react';
import { useDefaultFocus } from './default-focus.component';
import { type NavigatorHost, ParentIdContext, useNodeHost } from './navigator-context';
import { type ItemState, type NodeProps, useNodeRegistration } from './node-registration.hook';

interface NodeHandle {
  focus: () => void;
  /** Lets go of where the focus last was under this node, so a move into it lands on its first
   *  control. */
  forget: () => void;
}

interface SpatialNodeProps extends NodeProps {
  children: ReactNode | ((state: ItemState) => ReactNode);
  ref?: Ref<NodeHandle>;
}

interface RegisteredProps extends NodeProps {
  /** Whether anything draws the state. */
  watched: boolean;
  /** Claims the focus as it mounts, as inside a `<DefaultFocus>`. */
  autoFocus?: boolean;
  ref?: Ref<NodeHandle>;
}

interface SpatialNodeAt {
  host: NavigatorHost;
  id: string;
  state: ItemState;
}

/** The node a component is: registered while it is mounted, claiming the focus
 *  where it is asked to, and driven through `ref`. What it draws goes under
 *  `<ParentIdContext.Provider value={id}>`, so the nodes inside find it. */
function useSpatialNode({ ref, autoFocus = false, ...node }: RegisteredProps): SpatialNodeAt {
  const { host } = useNodeHost();
  const { id, state } = useNodeRegistration(node);
  const opensHere = useDefaultFocus() || autoFocus;
  const claimsFocus = opensHere && node.focusable === true;

  useImperativeHandle(
    ref,
    () => ({
      focus: () => host.requestFocus(id),
      forget: () => host.navigator.forget(id),
    }),
    [host, id],
  );

  useEffect(() => {
    if (claimsFocus) {
      host.claimFocus(id);
    }
  }, [host, id, claimsFocus]);

  return { host, id, state };
}

function SpatialNode({ children, ...node }: Readonly<SpatialNodeProps>) {
  const { id, state } = useSpatialNode({ ...node, watched: typeof children === 'function' });
  return (
    <ParentIdContext.Provider value={id}>
      {typeof children === 'function' ? children(state) : children}
    </ParentIdContext.Provider>
  );
}

export type { NodeHandle, SpatialNodeAt, SpatialNodeProps };
export { SpatialNode, useSpatialNode };
