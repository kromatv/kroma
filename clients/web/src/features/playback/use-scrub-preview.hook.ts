import type { SeekTarget } from '@kromatv/ui';
import { useCallback, useRef, useState } from 'react';

export interface ScrubPreview extends Pick<SeekTarget, 'scrubPreview' | 'scrubCommit'> {
  /** Where the handle is drawn while a scrub is in flight, in seconds. */
  seekPreview: number | null;
}

/** A scrub moves a preview only; letting go asks for one seek, there. */
export function useScrubPreview(seekTo: (sec: number) => unknown): ScrubPreview {
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const latest = useRef<number | null>(null);

  const scrubPreview = useCallback((sec: number | null) => {
    latest.current = sec;
    setSeekPreview(sec);
  }, []);
  const scrubCommit = useCallback(() => {
    const target = latest.current;
    scrubPreview(null);
    if (target !== null) {
      seekTo(target);
    }
  }, [scrubPreview, seekTo]);

  return { seekPreview, scrubPreview, scrubCommit };
}
