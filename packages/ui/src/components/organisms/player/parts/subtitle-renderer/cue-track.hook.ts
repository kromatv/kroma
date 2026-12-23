import type { Cue } from '@kromatv/core';
import { useEffect, useEffectEvent, useState } from 'react';
import { readCues } from './read-cues';

const NO_CUES: Cue[] = [];

/** The cues of the track at `url`, empty until they are read. A track is read
 * once for as long as the caller is mounted, so switching back to it is instant. */
export function useCueTrack(url: string | null, onFailed: () => void): Cue[] {
  const [loaded, setLoaded] = useState<Readonly<Record<string, Cue[]>>>({});
  const isLoaded = useEffectEvent((track: string) => track in loaded);
  const reportFailed = useEffectEvent(onFailed);

  useEffect(() => {
    if (!url || isLoaded(url)) {
      return undefined;
    }
    let left = false;
    readCues(url)
      .then((cues) => setLoaded((held) => ({ ...held, [url]: cues })))
      .catch(() => {
        if (!left) {
          reportFailed();
        }
      });
    return () => {
      left = true;
    };
  }, [url]);

  return (url ? loaded[url] : undefined) ?? NO_CUES;
}
