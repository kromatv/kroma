import type { CallMedia } from '@kromatv/core';
import { openCamera } from './browser-camera';
import { BrowserConnection } from './browser-connection';
import { deviceAllowed } from './browser-devices';
import { openMicrophone } from './browser-voice';

const connectionSaysWhereItStands = () => 'connectionState' in RTCPeerConnection.prototype;

/** The browser's sound and pictures in a room's call: the microphone and
 * the camera through `getUserMedia`, and each connection through an
 * `RTCPeerConnection` that plays its voice in an element of its own. Nothing in
 * a browser with no peer connections, or whose own never say where they stand,
 * as Chromium's before 72: a room has no call there. */
export function browserCallMedia(): CallMedia | undefined {
  if (typeof RTCPeerConnection === 'undefined' || !connectionSaysWhereItStands()) {
    return undefined;
  }
  return {
    allowed: deviceAllowed,
    microphone: openMicrophone,
    camera: openCamera,
    connect: (iceServers) => new BrowserConnection(iceServers),
  };
}
