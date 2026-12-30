import { NavigatorNode } from '@kromatv/spatial-nav/react';
import type { ReactNode } from 'react';

interface FocusPlaceProps {
  children: ReactNode;
  /** Its place among its siblings, from 0. A control that mounts late takes the last one without
   *  it. */
  at?: number;
  /** Whether a move into the group lands here, from wherever it comes. */
  preferred?: boolean;
}

/** A place in a group of controls: where what it holds comes in the order the remote walks, for the
 *  lines of a list that mount as it slides, and whether the group is entered there. */
function FocusPlace({ children, at, preferred }: Readonly<FocusPlaceProps>) {
  return (
    <NavigatorNode index={at} preferred={preferred}>
      {children}
    </NavigatorNode>
  );
}

export type { FocusPlaceProps };
export { FocusPlace };
