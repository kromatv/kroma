import type { PlayEnv } from '@kromatv/core';
import { getTauri, mpvAvailable } from '#tv/shared/playback/engine';

const FIRST_MSE_HEVC_CHROME = 99;
const FIRST_OWN_HLS_CHROME = 142;

const inTauriOnMac = (ua: string) => getTauri() !== null && /Mac|Macintosh/i.test(ua);

const isWebos = (ua: string) =>
  /web0?s/i.test(ua) || Reflect.get(globalThis, 'webOS') !== undefined;

function chromeVersion(ua: string): number | null {
  const chrome = /Chrome\/(\d+)/i.exec(ua);
  return chrome === null ? null : Number(chrome[1]);
}

// Before Chromium 99, webOS cannot decode HEVC through MSE; its native pipeline plays the master.
function predatesMseHevc(ua: string): boolean {
  const chrome = chromeVersion(ua);
  return chrome !== null && chrome < FIRST_MSE_HEVC_CHROME;
}

/**
 * Whether the element's own HLS stack is the one Chrome ships since 142. It opens
 * a master still being remuxed near its end and counts from there, so the film
 * starts minutes in with a clock that says zero.
 */
export function joinsHlsNearItsEnd(ua: string): boolean {
  const chrome = chromeVersion(ua);
  return chrome !== null && chrome >= FIRST_OWN_HLS_CHROME;
}

export function detectTvEnv(): PlayEnv {
  if (mpvAvailable()) {
    return { platform: 'desktop', safari: false };
  }
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  // Tauri on macOS is WKWebView, so it plays like Safari and starts no mpv window.
  if (inTauriOnMac(ua)) {
    return { platform: 'web', safari: true };
  }
  const webos = isWebos(ua);
  return {
    platform: webos ? 'webos' : 'tizen',
    safari: false,
    nativeHls: webos && predatesMseHevc(ua),
  };
}
