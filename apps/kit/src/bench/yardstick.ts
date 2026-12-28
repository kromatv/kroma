const WORDS = Array.from({ length: 64 }, (_, at) => `word-${at}`);

const STEPS = 4000;

const SAID = Array.from({ length: Math.ceil(STEPS / WORDS.length) }, () => WORDS)
  .flat()
  .slice(0, STEPS);

function work(): number {
  const seen = new Map<string, { at: number; next: string }>();
  SAID.forEach((word, step) => {
    seen.set(word, { at: step + (seen.get(word)?.at ?? 0), next: `${word}-${step % 8}` });
  });
  return seen.size;
}

/** The same piece of work, timed again beside every measurement. A computer
 *  whose speed changes from one second to the next slows both alike, so a cost
 *  counted in yardsticks stays the same. */
export class Yardstick {
  /** The least it ever took, in milliseconds. */
  fastest = Number.POSITIVE_INFINITY;

  /** How many milliseconds the work takes at this moment. */
  now(): number {
    const before = performance.now();
    work();
    const took = performance.now() - before;
    this.fastest = Math.min(this.fastest, took);
    return took;
  }

  /** Runs it until the engine has compiled it. */
  warmUp(): this {
    Array.from({ length: 100 }, () => this.now());
    return this;
  }
}
