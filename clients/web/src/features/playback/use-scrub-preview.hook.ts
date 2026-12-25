import type { PlayerController } from '@kromatv/ui';
import { useRef, useState } from 'react';

export interface ScrubPreview extends Pick<
  PlayerController,
  'scrubPreview' | 'scrubCommit' | 'scrubAim'
> {
  /** Where the handle is drawn while a scrub is in flight, in seconds. */
  seekPreview: number | null;
}

/** A scrub moves a preview only; letting go asks for one seek, there. `scrubAim`
 * hears of every place on the way, a drag's as well as a cursor's. */
export function useScrubPreview(
  seekTo: (sec: number) => unknown,
  scrubAim?: (sec: number | null) => void,
): ScrubPreview {
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const latest = useRef<number | null>(null);

  const scrubPreview = (sec: number | null) => {
    latest.current = sec;
    setSeekPreview(sec);
    scrubAim?.(sec);
  };
  const scrubCommit = () => {
    const target = latest.current;
    scrubPreview(null);
    if (target !== null) {
      seekTo(target);
    }
  };

  return { seekPreview, scrubPreview, scrubCommit, scrubAim };
}
