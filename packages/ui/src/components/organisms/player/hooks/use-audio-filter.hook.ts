import { type RefObject, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useDeviceStore } from '#ui/lib/device/device-store';
import {
  createAudioFilterOwner,
  rememberAudioFilter,
  storedAudioFilter,
} from '../lib/audio-filter';
import { hasAudioContext } from '../lib/audio-output';
import type { AudioFilterMode } from '../types';

function subscribeNever(): () => void {
  return () => {};
}

/** `remountKey` must change whenever the parent remounts the <video>, so the
 * graph re-attaches to the fresh element. `boost` is the gain on top of the
 * element's own volume (1 = none): above 1 the web's volume past 100%, below
 * 1 the film made quieter without moving the volume the person set. */
export function useAudioFilter(
  videoRef: RefObject<HTMLVideoElement | null>,
  remountKey: string,
  boost = 1,
): { mode: AudioFilterMode; setMode: (mode: AudioFilterMode) => void; supported: boolean } {
  const store = useDeviceStore();
  const [owner] = useState(createAudioFilterOwner);
  useEffect(() => owner.retain(), [owner]);
  const [mode, setMode] = useState<AudioFilterMode>('off');
  const supported = useSyncExternalStore(subscribeNever, hasAudioContext, () => false);

  useEffect(() => {
    // oxlint-disable-next-line react-compiler/set-state-in-effect -- storage is read after mount only, so hydration matches 'off'.
    setMode(storedAudioFilter(store));
  }, [store]);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- remountKey tracks the element identity.
  useEffect(() => {
    const v = videoRef.current;
    if (v) {
      owner.wire(v, { mode, boost });
    }
  }, [mode, boost, remountKey, videoRef, owner]);

  const choose = useCallback(
    (next: AudioFilterMode) => {
      setMode(next);
      rememberAudioFilter(next, store);
    },
    [store],
  );

  return { mode, setMode: choose, supported };
}
