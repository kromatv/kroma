import type { ShownPictures } from '@kromatv/client/media';
import { parsePictures, picturesAt, stretchUrl } from '@kromatv/core';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { type PlaybackClock, useAtPosition } from './running-position.hook';

const AHEAD_SEC = 20;
const KEPT = 3;

/** A track of pictures: `seconds` of the film in each file, `{nth}` in `url` for
 * which one, and how a file is read. */
export interface PictureTrack {
  url: string;
  seconds: number;
  read: (url: string) => Promise<string>;
}

type Stretches = Readonly<Record<string, readonly ShownPictures[]>>;

const withStretch = (held: Stretches, url: string, shown: readonly ShownPictures[]): Stretches =>
  Object.fromEntries([...Object.entries(held).slice(1 - KEPT), [url, shown]]);

// Nobody is told of a stretch that fails once the film has gone past it.
function whileThere(tell: () => void, begin: (told: () => void) => void): () => void {
  let left = false;
  begin(() => {
    if (!left) {
      tell();
    }
  });
  return () => {
    left = true;
  };
}

function useStretches(
  { url, seconds, read }: PictureTrack,
  positionSec: number,
  onFailed: () => void,
): Stretches {
  const [held, setHeld] = useState<Stretches>({});
  const wanted = (sec: number) => stretchUrl(url, Math.floor(sec / seconds));
  const [here, ahead] = [wanted(positionSec), wanted(positionSec + AHEAD_SEC)];

  const load = useEffectEvent((stretch: string, failed: () => void) => {
    if (stretch in held) {
      return;
    }
    read(stretch)
      .then((raw) => setHeld((known) => withStretch(known, stretch, parsePictures(raw))))
      .catch(failed);
  });
  const reportFailed = useEffectEvent(() => {
    if (Object.keys(held).length === 0) {
      onFailed();
    }
  });

  useEffect(() => whileThere(reportFailed, (failed) => load(here, failed)), [here]);

  useEffect(() => {
    if (ahead !== here) {
      load(ahead, () => undefined);
    }
  }, [ahead, here]);

  return held;
}

/** What a track of pictures shows at the position, null when nothing. The files
 * around the position are read as it comes to them. `onFailed` is told when the
 * first one cannot be. */
export function usePictureTrack(
  track: PictureTrack,
  clock: PlaybackClock,
  onFailed: () => void,
): ShownPictures | null {
  const { url, seconds } = track;
  const held = useStretches(track, clock.positionSec, onFailed);
  const shownAt = useCallback(
    (sec: number) => picturesAt(held[stretchUrl(url, Math.floor(sec / seconds))] ?? [], sec),
    [held, url, seconds],
  );
  return useAtPosition(clock, shownAt);
}
