import type { CallMedia } from '@kromatv/core';

type PhoneCall = typeof import('#mobile/lib/call/phone-call-media');

const phoneCall = (): PhoneCall => require('#mobile/lib/call/phone-call-media');

/** The phone's sound and pictures in a room's call, loaded the first time
 * someone talks or a device opens: its WebRTC engine starts as its module
 * loads, so the app's launch never pays for it. */
export const callOnDemand: CallMedia = {
  allowed: (device) => phoneCall().phoneCallMedia.allowed(device),
  microphone: (lost) => phoneCall().phoneCallMedia.microphone(lost),
  camera: (lost) => phoneCall().phoneCallMedia.camera(lost),
  connect: (iceServers) => phoneCall().phoneCallMedia.connect(iceServers),
};
