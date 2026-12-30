import { useEffect, useState } from 'react';
import { type Ahead, createAhead } from './ahead';
import { filledAhead, madeAhead, type NavStack } from './nav-stack';

type Step = (stack: NavStack) => NavStack;

/** The screens to make before they are opened, put in the stack by `beside`, which leaves the one
 *  the viewer sees where it is. `front` is the key of that one. */
export function useAhead(beside: (step: Step) => void, front: string): Ahead {
  const [ahead] = useState(() =>
    createAhead({
      make: (route) => beside((held) => madeAhead(held, route)),
      fill: (route) => beside((held) => filledAhead(held, route)),
    }),
  );
  useEffect(() => ahead.front(front), [ahead, front]);
  return ahead;
}
