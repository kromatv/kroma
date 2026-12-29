import { NavigatorNode, type NodeHandle } from '@kromatv/spatial-nav/react';
import { Activity, type ReactNode, type Ref, useState } from 'react';
import { type ScreenMotion, ScreenMotionContext } from '../scroll/page-turns';
import { createFocusEntry, FocusEntryProvider } from './focus-entry';

interface FocusScreenProps {
  /** Hidden, the screen keeps its state, its scroll and its place, draws
   *  nothing, and runs none of its effects. */
  shown: boolean;
  /** What it does on the way: one that comes `in` draws only the rows in view of its pages, and
   *  the others once it is `still`, the default. Hidden, it takes `in` for the next time. */
  motion?: ScreenMotion;
  children: ReactNode;
  ref?: Ref<NodeHandle>;
}

/**
 * One screen of a `<FocusScope>` that keeps several. Each decides on its own
 * where its focus opens, and the focus goes back to the control it was left on
 * when the screen is shown again.
 */
function FocusScreen({ shown, motion = 'still', children, ref }: Readonly<FocusScreenProps>) {
  const [entry] = useState(createFocusEntry);
  return (
    <Activity mode={shown ? 'visible' : 'hidden'}>
      <ScreenMotionContext value={motion}>
        <FocusEntryProvider value={entry}>
          <NavigatorNode ref={ref} resumes>
            {children}
          </NavigatorNode>
        </FocusEntryProvider>
      </ScreenMotionContext>
    </Activity>
  );
}

export type { FocusScreenProps };
export { FocusScreen };
