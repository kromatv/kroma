// What the platform player may hold while it plays.
//
// Media3's allocator takes its 64 KB segments from the JAVA heap, and its
// default ceiling is 2200 of them (about 137 MiB) against a growth limit that
// is 48 MB on the smaller Android TV boxes. Only the 50 second forward buffer
// bounds it, so a direct-played file reaches the limit long before the buffer
// is full and the loader dies with an OutOfMemoryError. AVFoundation buffers
// outside any such limit, so Apple keeps its own defaults.

import { Platform } from 'react-native';

const MAX_BUFFER_BYTES = 16 * 1024 * 1024;
const FORWARD_BUFFER_SEC = 20;

export interface NativeBufferBudget {
  preferredForwardBufferDuration: number;
  maxBufferBytes: number;
}

const PLAYERS = {
  ios: { plane: 'AVPlayer', device: 'Apple TV', fineRate: true },
  android: { plane: 'media3', device: 'Android TV', fineRate: true },
  tizen: { plane: 'capi-media-player', device: 'Samsung TV', fineRate: false },
  webos: { plane: 'uMediaServer', device: 'LG TV', fineRate: false },
} as const;

type NativePlayerOs = keyof typeof PLAYERS;

type NativePlayer = (typeof PLAYERS)[NativePlayerOs];

function isNativePlayerOs(os: string): os is NativePlayerOs {
  return Object.hasOwn(PLAYERS, os);
}

/** The OS whose platform player plays natively: AVPlayer on `ios`, Media3 on
 * `android`, capi-media-player on `tizen`, uMediaServer on `webos`. */
export function nativePlayerOs(): NativePlayerOs {
  const os: string = Platform.OS;
  return isNativePlayerOs(os) ? os : 'android';
}

/** The platform player's name, as the stats panel and the logs spell it. */
export function nativePlayerPlane(): NativePlayer['plane'] {
  return PLAYERS[nativePlayerOs()].plane;
}

/** Whether the platform player plays a few percent faster or slower with the
 * pitch kept: AVPlayer and Media3 do, while Samsung's player mutes and LG's does
 * not support any rate but 1 (`docs/reference/tv-playback-rate.md`). */
export function nativeFineRate(): boolean {
  return PLAYERS[nativePlayerOs()].fineRate;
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
