import { NavigatorNode } from '@kromatv/spatial-nav/react';
import { Activity, type ReactNode, useState } from 'react';
import { createFocusEntry, FocusEntryProvider } from './focus-entry';

interface FocusScreenProps {
  /** Hidden, the screen keeps its state, its scroll and its place, draws
   *  nothing, and runs none of its effects. */
  shown: boolean;
  children: ReactNode;
}

/**
 * One screen of a `<FocusScope>` that keeps several. Each decides on its own
 * where its focus opens, and the focus goes back to the control it was left on
 * when the screen is shown again.
 */
function FocusScreen({ shown, children }: Readonly<FocusScreenProps>) {
  const [entry] = useState(createFocusEntry);
  return (
    <Activity mode={shown ? 'visible' : 'hidden'}>
      <FocusEntryProvider value={entry}>
        <NavigatorNode resumes>{children}</NavigatorNode>
      </FocusEntryProvider>
    </Activity>
  );
}

export type { FocusScreenProps };
export { FocusScreen };
