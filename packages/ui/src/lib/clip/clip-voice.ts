const speaking = new Set<symbol>();
const listening = new Set<() => void>();

function change(turn: () => void): void {
  turn();
  for (const told of listening) {
    told();
  }
}

/** Says that a clip is heard, or is about to be, until the returned call. */
export function speak(): () => void {
  const voice = Symbol('clip');
  change(() => speaking.add(voice));
  return () => change(() => speaking.delete(voice));
}

/** Whether a clip is heard on this device, or is about to be. */
export const isClipHeard = (): boolean => speaking.size > 0;

/** Calls `told` when a clip starts to be heard and when it no longer is. */
export function onClipVoice(told: () => void): () => void {
  listening.add(told);
  return () => {
    listening.delete(told);
  };
}
