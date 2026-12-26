import { useReducedMotion } from '@kromatv/ui/reduced-motion';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { Frameloop } from './canvas';
import type { StageProps } from './stage.component';

function useAwake(): boolean {
  const [awake, setAwake] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setAwake(state === 'active'));
    return () => listener.remove();
  }, []);
  return awake;
}

/** How often a stage of an app is drawn. An app behind another one may not draw at all. */
export function useAppFrameloop({ paused }: Pick<StageProps, 'paused'>): Frameloop {
  const awake = useAwake();
  const still = useReducedMotion();
  if (paused || !awake) {
    return 'never';
  }
  return still ? 'demand' : 'always';
}
