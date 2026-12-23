const BEAT_MS = 10_000;

interface CastBeat {
  needed: () => boolean;
  announce: () => Promise<void>;
}

/** Announces at once and then ten seconds after each answer, for as long as it
 * is `needed`. A failed announce is left to the next beat. */
export function startCastBeat({ needed, announce }: CastBeat): () => void {
  let stopped = false;
  let next: ReturnType<typeof setTimeout> | undefined;

  const beat = async () => {
    if (needed()) {
      await announce().catch(() => undefined);
    }
    if (!stopped) {
      next = setTimeout(() => {
        void beat();
      }, BEAT_MS);
    }
  };

  void beat();
  return () => {
    stopped = true;
    clearTimeout(next);
  };
}
