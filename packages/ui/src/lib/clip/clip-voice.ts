import { createListeners } from '#ui/core/listeners';

const speaking = new Set<symbol>();
const { subscribe, notify } = createListeners();

/** Says that a clip is heard, or is about to be, until the returned call. */
export function speak(): () => void {
  const voice = Symbol('clip');
  speaking.add(voice);
  notify();
  return () => {
    speaking.delete(voice);
    notify();
  };
}

/** Whether a clip is heard on this device, or is about to be. */
export const isClipHeard = (): boolean => speaking.size > 0;

/** Calls `told` when a clip starts to be heard and when it no longer is. */
export const onClipVoice = subscribe;
