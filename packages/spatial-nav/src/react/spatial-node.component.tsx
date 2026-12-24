import { type ReactNode, type Ref, useEffect, useImperativeHandle } from 'react';
import { useDefaultFocus } from './default-focus.component';
import { ParentIdContext, useNodeHost } from './navigator-context';
import { type ItemState, type NodeProps, useNodeRegistration } from './node-registration.hook';

interface NodeHandle {
  focus: () => void;
}

interface SpatialNodeProps extends NodeProps {
  children: ReactNode | ((state: ItemState) => ReactNode);
  ref?: Ref<NodeHandle>;
}

function SpatialNode({ children, ref, ...node }: Readonly<SpatialNodeProps>) {
  const { host } = useNodeHost();
  const { id, state } = useNodeRegistration({ ...node, watched: typeof children === 'function' });
  const claimsFocus = useDefaultFocus() && node.focusable === true;

  useImperativeHandle(ref, () => ({ focus: () => host.requestFocus(id) }), [host, id]);

  useEffect(() => {
    if (claimsFocus) {
      host.claimFocus(id);
    }
  }, [host, id, claimsFocus]);

  return (
    <ParentIdContext.Provider value={id}>
      {typeof children === 'function' ? children(state) : children}
    </ParentIdContext.Provider>
  );
}

export type { NodeHandle, SpatialNodeProps };
export { SpatialNode };
