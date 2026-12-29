import { type Dispatch, type SetStateAction, startTransition, useEffect, useState } from 'react';
import { type Ahead, createAhead } from './ahead';
import { filledAhead, madeAhead, type NavStack } from './nav-stack';

/** The screens to make before they are opened, put in the stack that `setStack` changes. `front`
 *  is the key of the screen the viewer sees. */
export function useAhead(setStack: Dispatch<SetStateAction<NavStack>>, front: string): Ahead {
  const [ahead] = useState(() =>
    createAhead({
      make: (route) => startTransition(() => setStack((held) => madeAhead(held, route))),
      fill: (route) => startTransition(() => setStack((held) => filledAhead(held, route))),
    }),
  );
  useEffect(() => ahead.front(front), [ahead, front]);
  return ahead;
}
