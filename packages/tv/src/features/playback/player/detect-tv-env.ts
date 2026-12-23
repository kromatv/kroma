import type { PlayEnv } from '@kromatv/core';
import { getTauri, mpvAvailable } from '#tv/shared/playback/engine';

const FIRST_MSE_HEVC_CHROME = 99;

const inTauriOnMac = (ua: string) => getTauri() !== null && /Mac|Macintosh/i.test(ua);

const isWebos = (ua: string) =>
  /web0?s/i.test(ua) || Reflect.get(globalThis, 'webOS') !== undefined;

// Legacy webOS engines (Chromium < 99, pre-2024 models) cannot decode HEVC
// through MSE/hls.js; their native media pipeline plays the HLS master directly.
function predatesMseHevc(ua: string): boolean {
  const chrome = /Chrome\/(\d+)/i.exec(ua);
  return chrome !== null && Number(chrome[1]) < FIRST_MSE_HEVC_CHROME;
}

export function detectTvEnv(): PlayEnv {
  if (mpvAvailable()) {
    return { platform: 'desktop', safari: false };
  }
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  // Tauri on macOS is WKWebView (Safari engine: native HEVC + AC3/EAC3), so treating
  // it as Safari web matches the in-page <video> and spawns no second mpv window.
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
