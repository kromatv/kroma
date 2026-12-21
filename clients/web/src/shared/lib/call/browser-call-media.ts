import type { CallMedia } from '@kromatv/core';
import { BrowserConnection } from '#web/shared/lib/call/browser-connection';
import { openMicrophone } from '#web/shared/lib/call/browser-voice';

/** The browser's sound in a room's call: the microphone through
 * `getUserMedia`, and each connection through an `RTCPeerConnection` that
 * plays its voice in an element of its own. Nothing in a browser with no peer
 * connections, where a room has no call. */
export function browserCallMedia(): CallMedia | undefined {
  if (typeof RTCPeerConnection === 'undefined') {
    return undefined;
  }
  return {
    microphone: openMicrophone,
    connect: (iceServers) => new BrowserConnection(iceServers),
  };
}
