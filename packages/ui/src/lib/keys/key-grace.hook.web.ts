import { useRef } from 'react';
import { useCapturedKeys } from './captured-keys.hook';
import { resolveRemoteKey } from './remote-keys';

const KEY_GRACE_MS = 400;

/** Whether the last focus move came from a direction key. Native focus only moves by key. */
export function useKeyGrace(scoped: boolean): () => boolean {
  const keyAt = useRef(0);

  useCapturedKeys(
    (event) => {
      const key = resolveRemoteKey(event);
      if (key === 'Left' || key === 'Right') {
        keyAt.current = Date.now();
      }
    },
    { listening: scoped },
  );

  return () => Date.now() - keyAt.current <= KEY_GRACE_MS;
}
