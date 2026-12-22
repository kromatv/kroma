import { Suspense, useState } from 'react';
import { handedKey } from './handed-key';
import { PlusSection } from './plus-section.component';

type Place = 'top' | 'middle';

/** KROMA+ where the page has room for it: at the top for somebody who came to turn on the licence
 *  they bought, and among the other ways in for everyone else. */
export function PlusPlace({ at }: Readonly<{ at: Place }>) {
  const [place] = useState<Place>(() => (handedKey() ? 'top' : 'middle'));
  return place === at ? (
    <Suspense fallback={null}>
      <PlusSection />
    </Suspense>
  ) : null;
}
