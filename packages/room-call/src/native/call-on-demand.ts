import type { CallMedia } from '@kromatv/core';

type NativeCall = typeof import('./native-call-media');

const nativeCall = (): NativeCall => require('./native-call-media');

/** A native app's sound and pictures in a room's call, loaded the first time
 * someone talks or a device opens: its WebRTC engine starts as its module
 * loads, so the app's launch never pays for it. */
export const callOnDemand: CallMedia = {
  allowed: (device) => nativeCall().nativeCallMedia.allowed(device),
  microphone: (lost) => nativeCall().nativeCallMedia.microphone(lost),
  camera: (lost) => nativeCall().nativeCallMedia.camera(lost),
  connect: (iceServers) => nativeCall().nativeCallMedia.connect(iceServers),
};
