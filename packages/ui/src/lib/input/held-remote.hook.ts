import { useEffect } from 'react';
import { useInputGate } from '#ui/lib/input/input-gate';
import { useCapturedKeys } from '#ui/lib/keys/captured-keys.hook';
import { resolveRemoteKey } from '#ui/lib/keys/remote-keys';

function swallow(event: KeyboardEvent): void {
  if (resolveRemoteKey(event)) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}

/** Has nothing on the page hear the remote while `held`, on a key or on a press. */
export function useHeldRemote({ held }: Readonly<{ held: boolean }>): void {
  const { holdInput } = useInputGate();
  useEffect(() => (held ? holdInput() : undefined), [held, holdInput]);
  useCapturedKeys(swallow, { listening: held });
}
