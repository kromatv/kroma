const LATELY_MS = 5 * 60_000;
const SIGNS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'timeupdate'] as const;

let usedAt = Date.now();

const note = () => {
  usedAt = Date.now();
};

/** Notes what a visitor does in `page`: a key, a pointer, a film that plays. */
export function watchUse(page: Window): void {
  for (const sign of SIGNS) {
    page.document.addEventListener(sign, note, { capture: true, passive: true });
  }
}

/** Whether the visitor did something in the last minutes. */
export function wasUsedLately(now: number): boolean {
  return now - usedAt < LATELY_MS;
}
