import { useEffect, useEffectEvent } from 'react';
import type { TauriBridge } from '#tv/shared/playback/engine';

/** Hands `on` what the desktop shell says under `name`, until the caller goes away. */
export function useShellEvent(
  shell: TauriBridge | null,
  name: string,
  on: (payload: unknown) => void,
): void {
  const heard = useEffectEvent(on);
  useEffect(() => {
    if (!shell) {
      return undefined;
    }
    let stop: (() => void) | undefined;
    let gone = false;
    void shell.event
      .listen(name, ({ payload }) => heard(payload))
      .then((unlisten) => {
        if (gone) {
          unlisten();
        } else {
          stop = unlisten;
        }
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      stop?.();
    };
  }, [shell, name]);
}
