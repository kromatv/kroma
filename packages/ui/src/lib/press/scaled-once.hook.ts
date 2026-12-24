import { useState } from 'react';

/** Whether a control has been drawn at a scale other than its own size, now or
 *  before: from then on it needs a transform, if only to ease back to it. */
export function useScaledOnce(to: number): boolean {
  const scaled = to !== 1;
  const [seen, setSeen] = useState(scaled);
  if (scaled && !seen) {
    setSeen(true);
  }
  return seen || scaled;
}
