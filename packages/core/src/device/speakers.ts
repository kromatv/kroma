const ROOM = 6;

const counted = new WeakMap<object, number>();

function count(Context: typeof AudioContext): number {
  try {
    const context = new Context();
    const { maxChannelCount } = context.destination;
    context.close().catch(() => undefined);
    return maxChannelCount;
  } catch {
    return 0;
  }
}

/** Whether this browser plays to the six speakers of a home cinema, or to more. False where
 * there is no Web Audio to ask. Asked once a page, as it opens the sound of the machine. */
export function playsToSixSpeakers(): boolean {
  const Context = globalThis.AudioContext;
  if (Context === undefined) {
    return false;
  }
  const speakers = counted.get(Context) ?? count(Context);
  counted.set(Context, speakers);
  return speakers >= ROOM;
}
