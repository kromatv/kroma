import type { CallMedia } from '@kromatv/core';
import { openCamera } from '#web/shared/lib/call/browser-camera';
import { BrowserConnection } from '#web/shared/lib/call/browser-connection';
import { deviceAllowed } from '#web/shared/lib/call/browser-devices';
import { openMicrophone } from '#web/shared/lib/call/browser-voice';

/** The browser's sound and pictures in a room's call: the microphone and
 * the camera through `getUserMedia`, and each connection through an
 * `RTCPeerConnection` that plays its voice in an element of its own. Nothing in
 * a browser with no peer connections, where a room has no call. */
export function browserCallMedia(): CallMedia | undefined {
  if (typeof RTCPeerConnection === 'undefined') {
    return undefined;
  }
  return {
    allowed: deviceAllowed,
    microphone: openMicrophone,
    camera: openCamera,
    connect: (iceServers) => new BrowserConnection(iceServers),
  };
}
