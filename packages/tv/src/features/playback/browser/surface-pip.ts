import { webDocument } from '@kromatv/ui/kit';
import { useEffect } from 'react';
import type { Surface } from '#tv/shared/playback/engine';
import type { PipBinding } from '#tv/features/playback/player/playback-backend';

function videoPip(): boolean {
  return webDocument()?.pictureInPictureEnabled === true;
}

/** Whether `surface` can hand its picture to a picture-in-picture window here. */
export function browserPictureInPicture(surface: Surface): boolean {
  return surface === 'video' && videoPip();
}

/** Binds a `<video>` to `pip` through the browser's picture-in-picture API. */
export function useVideoPip(pip: PipBinding, video: HTMLVideoElement | null): void {
  const { attach, onStart, onStop } = pip;
  useEffect(() => {
    const doc = webDocument();
    if (!video || !doc || !videoPip()) {
      return undefined;
    }
    attach({
      startPictureInPicture: () => video.requestPictureInPicture().then(() => undefined),
      stopPictureInPicture: () => doc.exitPictureInPicture(),
    });
    const entered = () => onStart();
    const left = () => onStop(!video.paused);
    video.addEventListener('enterpictureinpicture', entered);
    video.addEventListener('leavepictureinpicture', left);
    return () => {
      video.removeEventListener('enterpictureinpicture', entered);
      video.removeEventListener('leavepictureinpicture', left);
      attach(null);
    };
  }, [attach, onStart, onStop, video]);
}
