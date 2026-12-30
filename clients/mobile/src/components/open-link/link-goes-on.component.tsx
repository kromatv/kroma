import { useEffect, useEffectEvent } from 'react';
import { useSignInFor } from './use-open-link.hook';

/** Goes to the profiles of the server that `page` is on, with no question. Draws
 *  nothing. */
export function LinkGoesOn({ page }: Readonly<{ page: URL }>): null {
  const signIn = useSignInFor(page);
  const goOn = useEffectEvent(() => signIn());
  useEffect(() => goOn(), []);
  return null;
}
