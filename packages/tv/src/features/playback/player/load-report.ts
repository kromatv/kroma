import type { Surface } from '#tv/shared/playback/engine';

const NO_VIDEO = {
  networkState: undefined,
  readyState: undefined,
  error: null,
  currentSrc: '',
  src: '',
};
const NO_ERROR: Partial<MediaError> = {};

/** The line for the log when a surface said nothing for `graceSec`: what the page's
 * `<video>` was doing, or that mpv, which has no element to ask, stayed silent. */
export function loadReport(
  surface: Surface,
  video: HTMLVideoElement | null,
  graceSec: number,
): string {
  if (surface === 'mpv') {
    return `[KROMA] ${surface} engine did not signal ready in ${graceSec}s`;
  }
  const { networkState, readyState, error, currentSrc, src } = video ?? NO_VIDEO;
  const { code = '-', message = '' } = error ?? NO_ERROR;
  return (
    `[KROMA] stream did not load in ${graceSec}s: networkState=${networkState} ` +
    `readyState=${readyState} errorCode=${code} ${message} ` +
    `src=${currentSrc || src || '(none)'}`
  );
}
