// The first source the browser can decode: the 4K60 HEVC master, else a 720p60 H.264
// (docs/reference/intro-film-codecs.md). Each `type` is read from the file's hvcC or avcC box, so
// a new encode reads it again (keep `-movflags +faststart`).
export const VIDEO_SOURCES = [
  {
    src: new URL('../../../assets/kroma-intro-hevc.mp4', import.meta.url).href,
    type: 'video/mp4; codecs="hvc1.1.6.L153.90, mp4a.40.2"',
  },
  {
    src: new URL('../../../assets/kroma-intro-h264.mp4', import.meta.url).href,
    type: 'video/mp4; codecs="avc1.640020, mp4a.40.2"',
  },
] as const;

// Not `inset`, which is Chromium 87: below it the intro's layers cover nothing.
export const PINNED = { top: 0, right: 0, bottom: 0, left: 0 } as const;

export const SAFETY_MS = 5400;
export { EXIT_MS, SAFETY_SLACK_MS } from '#ui/lib/brand/intro-timing';

// Bounded: a webview that says it is hidden while on screen never fires `visibilitychange`, and
// the intro would cover the app.
export const HIDDEN_RECHECKS = 3;
