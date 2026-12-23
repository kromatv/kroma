import { useState } from 'react';

/** Runs `run` in the render where `value` moved, so no frame shows what it replaces. */
export function useChanged(value: unknown, run: () => void): void {
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    run();
  }
}
