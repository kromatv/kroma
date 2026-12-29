const FIRST_MS = 1500;
const BEAT_MS = 10_000;

interface CastBeat {
  needed: () => boolean;
  announce: () => Promise<void>;
}

/** Announces after a moment, which leaves the event socket the time to make it useless, and then
 * ten seconds after each answer, for as long as it is `needed`. A failed announce is left to the
 * next beat. */
export function startCastBeat({ needed, announce }: CastBeat): () => void {
  let stopped = false;
  const after = (ms: number) =>
    setTimeout(() => {
      void beat();
    }, ms);

  const beat = async () => {
    if (needed()) {
      await announce().catch(() => undefined);
    }
    if (!stopped) {
      next = after(BEAT_MS);
    }
  };

  let next = after(FIRST_MS);
  return () => {
    stopped = true;
    clearTimeout(next);
  };
}
