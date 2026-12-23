import { useEffect, useMemo } from 'react';
import { VideoTexture } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { inItsColors } from '#site/lib/scene/in-its-colors';
import { PlayerPicture } from '#site/lib/screens/player-picture';

/** A picture follows its film from when it is made, so there is one however often a scene that
 *  waits for its models is begun again. */
const SHOTS = new WeakMap<HTMLVideoElement, VideoTexture>();

function shotOf(film: HTMLVideoElement): VideoTexture {
  const known = SHOTS.get(film);
  if (known) {
    return known;
  }
  const shot = new VideoTexture(film);
  inItsColors(shot);
  SHOTS.set(film, shot);
  return shot;
}

/** Lets go of the film too, so that the browser stops decoding it. */
function giveBack(film: HTMLVideoElement): void {
  SHOTS.get(film)?.dispose();
  SHOTS.delete(film);
  film.pause();
  film.load();
}

/** The picture of a film, for all the screens of a scene. */
export function useShot(film: HTMLVideoElement): VideoTexture {
  const shot = useMemo(() => shotOf(film), [film]);
  useEffect(() => () => giveBack(film), [film]);
  return shot;
}

/** A screen of this outline that plays a film. */
export function usePlayer(shot: VideoTexture, outline: Outline): PlayerPicture {
  const picture = useMemo(() => new PlayerPicture(shot, outline), [shot, outline]);
  useEffect(() => () => picture.dispose(), [picture]);
  return picture;
}
