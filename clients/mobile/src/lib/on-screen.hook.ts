import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Whether the app is the one on the phone's screen. */
export function useOnScreen(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const change = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => change.remove();
  }, []);
  return active;
}
