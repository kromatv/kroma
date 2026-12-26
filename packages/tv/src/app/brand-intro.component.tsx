import type { CompatVerdict } from '@kromatv/core';
import { KromaIntro } from '@kromatv/ui/intro';
import { sessionFlag } from '@kromatv/ui/kit';
import { useState } from 'react';

const introSeen = sessionFlag('kroma:intro-seen');

interface BrandIntroProps {
  isAppReady: boolean;
  compat: CompatVerdict;
}

/** The brand film over the app, once per launch. It opens onto the first screen, or onto the one
 *  that asks for an update. */
export function BrandIntro({ isAppReady, compat }: Readonly<BrandIntroProps>) {
  const [isDone, setIsDone] = useState(() => introSeen.isSet());
  if (isDone) {
    return null;
  }
  const finish = () => {
    introSeen.set();
    setIsDone(true);
  };
  return <KromaIntro isAppReady={isAppReady || compat === 'client-outdated'} onDone={finish} />;
}
