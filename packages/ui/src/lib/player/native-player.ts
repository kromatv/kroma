// Media3 takes its buffer from the Java heap and allows itself about 137 MiB, where the smaller
// Android TV boxes have 48: a direct-played file ran out of memory before the 50 second buffer was
// full. AVFoundation has no such limit.

import { Platform } from 'react-native';

const MAX_BUFFER_BYTES = 16 * 1024 * 1024;
const FORWARD_BUFFER_SEC = 20;

export interface NativeBufferBudget {
  preferredForwardBufferDuration: number;
  maxBufferBytes: number;
}

const PLAYERS = {
  ios: { plane: 'AVPlayer', device: 'Apple TV', fineRate: true, panel: false },
  android: { plane: 'media3', device: 'Android TV', fineRate: true, panel: false },
  tizen: { plane: 'capi-media-player', device: 'Samsung TV', fineRate: false, panel: false },
  webos: { plane: 'uMediaServer', device: 'LG TV', fineRate: false, panel: false },
  linux: { plane: 'mpv', device: 'Linux', fineRate: true, panel: true },
  windows: { plane: 'mpv', device: 'Windows', fineRate: true, panel: true },
  macos: { plane: 'mpv', device: 'Mac', fineRate: true, panel: true },
} as const;

type NativePlayerOs = keyof typeof PLAYERS;

type NativePlayer = (typeof PLAYERS)[NativePlayerOs];

function isNativePlayerOs(os: string): os is NativePlayerOs {
  return Object.hasOwn(PLAYERS, os);
}

/** The OS whose platform player plays natively: AVPlayer on `ios`, Media3 on
 * `android`, capi-media-player on `tizen`, uMediaServer on `webos`, mpv on `linux`, `macos` and `windows`. */
export function nativePlayerOs(): NativePlayerOs {
  const os: string = Platform.OS;
  return isNativePlayerOs(os) ? os : 'android';
}

/** The platform player's name, as the stats panel and the logs spell it. */
export function nativePlayerPlane(): NativePlayer['plane'] {
  return PLAYERS[nativePlayerOs()].plane;
}

/** Whether the platform player plays a few percent faster or slower with the
 * pitch kept: AVPlayer, Media3 and mpv do, while Samsung's player mutes and LG's does
 * not support any rate but 1 (`docs/reference/tv-playback-rate.md`). */
export function nativeFineRate(): boolean {
  return PLAYERS[nativePlayerOs()].fineRate;
}

/** Whether the system shows what plays beside its volume and moves it from there,
 * as a computer does. A television's remote moves the film by itself. */
export function nativeNowPlayingPanel(): boolean {
  return PLAYERS[nativePlayerOs()].panel;
}

/** The buffer bounds to hand expo-video's `bufferOptions`, or null where the
 * platform is left to decide for itself. */
export function nativeBufferBudget(): NativeBufferBudget | null {
  if (Platform.OS !== 'android') {
    return null;
  }
  return {
    preferredForwardBufferDuration: FORWARD_BUFFER_SEC,
    maxBufferBytes: MAX_BUFFER_BYTES,
  };
}

/** The device a native build runs on, as the player names it to the server. */
export function nativePlayerDevice(): NativePlayer['device'] {
  return PLAYERS[nativePlayerOs()].device;
}
