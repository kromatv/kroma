import type { Skip } from './transform.ts';

/** What one environment's build compiled ahead of time, and what it left to
 *  the runtime. */
export class CompileTally {
  private total = { compiled: 0, skipped: 0 };

  reset(): void {
    this.total = { compiled: 0, skipped: 0 };
  }

  add(module: { compiled: number; skipped: readonly Skip[] }): void {
    this.total.compiled += module.compiled;
    this.total.skipped += module.skipped.length;
  }

  summary(): string {
    const { compiled, skipped } = this.total;
    return `[kroma-atomic] ${compiled} declarations compiled ahead of time, ${skipped} left to the runtime`;
  }
}
