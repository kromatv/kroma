import type { DownloadChannel } from '#site/lib/download-channel';

/** Where the Android TV app of each channel is, in an address short enough to type with a remote. */
export const TV_FILES: Readonly<Record<DownloadChannel, string>> = {
  stable: '/tv.apk',
  canary: '/tv-canary.apk',
};
