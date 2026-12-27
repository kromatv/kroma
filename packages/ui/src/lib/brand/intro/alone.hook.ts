import { takeLaunchScreen } from '@kromatv/gl-film';
import { useState } from 'react';

/** Whether the film has the screen to itself: `cover` lets a splash go first, once the intro is under it. */
export function useAlone(onShown?: () => void) {
  const [isAlone, setIsAlone] = useState(!onShown);
  const cover = async () => {
    if (isAlone) {
      return;
    }
    const taken = takeLaunchScreen();
    onShown?.();
    await taken;
    setIsAlone(true);
  };
  return { isAlone, cover };
}
