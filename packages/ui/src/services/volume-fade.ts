const TICK_MS = 50;

interface VolumeFade {
  from: number;
  to: number;
  ms: number;
}

/** Walks a volume from one level to another on a timer of its own, which
 *  finishes even when the screen that started it is gone. Returns what stops it
 *  short; `onEnd` is then never called. */
export function fadeVolume(
  { from, to, ms }: VolumeFade,
  onLevel: (level: number) => void,
  onEnd?: () => void,
): () => void {
  const steps = Math.max(1, Math.round(ms / TICK_MS));
  let step = 0;
  const timer = setInterval(() => {
    step += 1;
    onLevel(Math.min(1, Math.max(0, from + (to - from) * (step / steps))));
    if (step >= steps) {
      clearInterval(timer);
      onEnd?.();
    }
  }, TICK_MS);
  return () => clearInterval(timer);
}
