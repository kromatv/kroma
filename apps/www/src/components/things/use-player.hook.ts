import { useEffect, useMemo } from 'react';
import { VideoTexture } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { inItsColors } from '#site/lib/scene/in-its-colors';
import { PlayerPicture } from '#site/lib/screens/player-picture';

/** The picture of a film, for all the screens of a scene. */
export function useShot(film: HTMLVideoElement): VideoTexture {
  const shot = useMemo(() => {
    const playing = new VideoTexture(film);
    inItsColors(playing);
    return playing;
  }, [film]);
  useEffect(() => () => shot.dispose(), [shot]);
  return shot;
}

/** A screen of this outline that plays a film. */
export function usePlayer(shot: VideoTexture, outline: Outline): PlayerPicture {
  const picture = useMemo(() => new PlayerPicture(shot, outline), [shot, outline]);
  useEffect(() => () => picture.dispose(), [picture]);
  return picture;
}
