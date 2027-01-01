import { webDocument } from '#ui/lib/dom/dom';

/** Whether this runtime has Web Audio. False on native, where the engines level audio
 *  themselves. */
export function hasAudioContext(): boolean {
  // oxlint-disable-next-line no-restricted-globals -- audited - this IS the capability probe; false on native, where the engines level audio themselves.
  return typeof AudioContext !== 'undefined';
}

const doNothing = () => {};

const ROOM = 6;

// A context plays to two speakers until it is told of more.
function playToAll(destination: AudioDestinationNode): void {
  if (destination.maxChannelCount >= ROOM) {
    destination.channelCount = ROOM;
  }
}

function onGesture(run: () => void): () => void {
  const doc = webDocument();
  doc?.addEventListener('pointerdown', run, true);
  doc?.addEventListener('keydown', run, true);
  return () => {
    doc?.removeEventListener('pointerdown', run, true);
    doc?.removeEventListener('keydown', run, true);
  };
}

/** One AudioContext, opened the first time it is asked for and kept until `close`. */
export function createAudioOutput() {
  // oxlint-disable-next-line no-restricted-globals -- a TYPE reference, erased at build; no value is read.
  let ctx: AudioContext | null = null;
  let unlisten = doNothing;
  const resume = () => {
    if (ctx?.state === 'suspended') {
      void ctx.resume();
    }
  };
  const open = () => {
    if (!ctx && hasAudioContext()) {
      // oxlint-disable-next-line no-restricted-globals -- audited - guarded by hasAudioContext(); the native engines level audio themselves.
      ctx = new AudioContext();
      playToAll(ctx.destination);
      // Restored settings are not a user gesture: the context can start suspended, which mutes the
      // audio, until any interaction.
      unlisten = onGesture(resume);
    }
    resume();
    return ctx;
  };
  const close = () => {
    const closing = ctx;
    ctx = null;
    unlisten();
    void closing?.close().catch(() => undefined);
    return closing;
  };
  return { open, close };
}
