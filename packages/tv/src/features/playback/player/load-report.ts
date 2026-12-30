const NO_VIDEO = {
  networkState: undefined,
  readyState: undefined,
  error: null,
  currentSrc: '',
  src: '',
};
const NO_ERROR: Partial<MediaError> = {};

/** The line for the log when a surface said nothing for `graceSec`: what the page's
 * `<video>` was doing. */
export function loadReport(video: HTMLVideoElement | null, graceSec: number): string {
  const { networkState, readyState, error, currentSrc, src } = video ?? NO_VIDEO;
  const { code = '-', message = '' } = error ?? NO_ERROR;
  return (
    `[KROMA] stream did not load in ${graceSec}s: networkState=${networkState} ` +
    `readyState=${readyState} errorCode=${code} ${message} ` +
    `src=${currentSrc || src || '(none)'}`
  );
}
