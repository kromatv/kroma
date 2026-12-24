interface AppleVideo {
  webkitEnterFullscreen: () => void;
}

function isAppleVideo(video: object): video is AppleVideo {
  return 'webkitEnterFullscreen' in video && typeof video.webkitEnterFullscreen === 'function';
}

/** Takes the frame in or out of fullscreen. iPhone Safari has no fullscreen for
 * an element, so there the video opens its own player. */
export function toggleFullscreen(
  frame: HTMLElement | null | undefined,
  video: HTMLVideoElement | null,
): void {
  if (!frame) {
    return;
  }
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  } else if (document.fullscreenEnabled && typeof frame.requestFullscreen === 'function') {
    void frame.requestFullscreen();
  } else if (video && isAppleVideo(video)) {
    video.webkitEnterFullscreen();
  }
}
