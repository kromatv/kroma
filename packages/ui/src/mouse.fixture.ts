import { fireEvent } from '@testing-library/react';

/** A mouse event that says it happened at `stamp`, which is what a speed is read from. */
export function mouse(
  kind: string,
  node: Element | Document,
  { stamp, ...init }: MouseEventInit & { stamp: number },
) {
  const event = new MouseEvent(kind, { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, 'timeStamp', { value: stamp });
  fireEvent(node, event);
}
