// React's fiber, as React DevTools reads it: a <Profiler> times a commit but cannot name what is
// in it. React clones a fiber only when it works on it, which is the only time `flags` is reset
// and `alternate` linked: elsewhere both are left over from birth, so `record.ts` first finds what
// React has just written.

/** React's own flag for "this fiber rendered in the commit it was written in". */
const PERFORMED_WORK = 0b1;

/** `HostComponent`: a real element, a DOM node or a native view. */
const HOST_COMPONENT = 5;

interface Fiber {
  tag: number;
  type: unknown;
  flags: number;
  child: Fiber | null;
  sibling: Fiber | null;
  alternate: Fiber | null;
  memoizedProps: unknown;
  memoizedState: unknown;
  actualDuration?: number;
}

interface Root {
  current: Fiber;
}

type Named = { displayName?: string; name?: string; render?: Named };

const isNamed = (type: unknown): type is Named =>
  typeof type === 'function' || (typeof type === 'object' && type !== null);

const ownName = ({ displayName, name }: Named): string | null => displayName ?? name ?? null;

/** The name a person would recognise: the component's, or the element's. A
 * wrapper (forwardRef) holds the component that has the name. */
function nameOf({ type }: Fiber): string | null {
  if (typeof type === 'string') {
    return type;
  }
  if (!isNamed(type)) {
    return null;
  }
  return typeof type === 'function' ? ownName(type) : wrapperName(type);
}

function wrapperName({ displayName, render }: Named): string | null {
  return displayName ?? (render ? ownName(render) : null);
}

/** Whether this fiber is an element the platform draws: a `div` under react-dom,
 * an `RCTView` under React Native. */
function isHost(fiber: Fiber): boolean {
  return fiber.tag === HOST_COMPONENT;
}

/** Only meaningful on a fiber React has just written. See the note above. */
function performedWork(fiber: Fiber): boolean {
  return (fiber.flags & PERFORMED_WORK) !== 0;
}

/** Every fiber in the tree, depth first. */
function* walk(root: Root): Generator<Fiber> {
  const stack: (Fiber | null)[] = [root.current];
  while (stack.length > 0) {
    const fiber = stack.pop();
    if (!fiber) {
      continue;
    }
    yield fiber;
    stack.push(fiber.child, fiber.sibling);
  }
}

export type { Fiber, Root };
export { HOST_COMPONENT, isHost, nameOf, PERFORMED_WORK, performedWork, walk };
