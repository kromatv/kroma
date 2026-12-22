import type { IceCandidate } from '@kromatv/client/together';

/** The person's own voice while the microphone is open: how loud it is right
 * now, from 0 to 1, and `stop`, which closes the microphone. */
export interface CallVoice {
  level: () => number;
  stop: () => void;
}

/** Why a microphone did not open: the person or the browser said no, which
 * the site's settings allow again, the device said no for the app, which its
 * settings allow again, the device has none, or the page is not on a secure
 * address, where a browser offers no microphone at all. */
export type MicrophoneRefusal = 'refused' | 'settings' | 'missing' | 'insecure';

/** What a {@link CallConnection} says as it goes: each network path it found
 * for the other side, null after the last, and that it failed for good. */
export interface CallConnectionEvents {
  path: (candidate: IceCandidate | null) => void;
  failed: () => void;
}

/** One connection to another device, as the platform makes it. It plays the
 * voice it brings by itself, until `close`. The descriptions it takes and
 * gives are the setup messages' `sdp`. */
export interface CallConnection {
  on: (events: CallConnectionEvents) => void;
  /** The listening side: a description that asks for the other's voice. */
  offer: () => Promise<string>;
  /** The talking side: takes the listener's description, sends `voice`, and
   * gives the answer. */
  answer: (sdp: string, voice: CallVoice) => Promise<string>;
  accept: (sdp: string) => Promise<void>;
  path: (candidate: IceCandidate) => Promise<void>;
  close: () => void;
}

/** What a device does with sound in a room's call, on its own platform. */
export interface CallMedia {
  /** Opens the microphone, or says why it did not. */
  microphone: () => Promise<CallVoice | MicrophoneRefusal>;
  /** A connection to one other device, through `iceServers`. */
  connect: (iceServers: readonly RTCIceServer[]) => CallConnection;
}
