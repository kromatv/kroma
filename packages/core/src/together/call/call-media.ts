import type { IceCandidate } from '@kromatv/client/together';

/** The person's own voice while the microphone is open: how loud it is right
 * now, from 0 to 1, and `stop`, which closes the microphone. */
export interface CallVoice {
  level: () => number;
  stop: () => void;
}

/** A moving picture of a call: a person's own camera, or the face a
 * connection brings. Only the platform that made it can draw it. */
export interface CallPicture {
  readonly id: string;
}

/** What draws a {@link CallPicture} on its platform is handed: the picture, and
 * whether to draw it the way a mirror would, as a person expects their own. */
export interface FacePictureProps {
  picture: CallPicture;
  mirrored: boolean;
}

/** The person's own camera while it is on: its `picture` for their own
 * screen, and `stop`, which turns the camera off. */
export interface CallCamera {
  readonly picture: CallPicture;
  stop: () => void;
}

/** What a device sends to everyone who hears and sees it, each null while it
 * is off. */
export interface CallSending {
  voice: CallVoice | null;
  camera: CallCamera | null;
}

/** Why a microphone or a camera did not open: the person or the browser said
 * no, which the site's settings allow again, the device said no for the app,
 * which its settings allow again, the device has none, another app holds it,
 * or the page is not on a secure address, where a browser offers none at
 * all. */
export type CallRefusal = 'refused' | 'settings' | 'missing' | 'busy' | 'insecure';

/** Where a connection stands: up, down for now, or failed for good. */
export type CallPathState = 'up' | 'broken' | 'failed';

/** What a {@link CallConnection} says as it goes: each network path it found
 * for the other side, null after the last, where it stands, and the face it
 * brings, which moves only while the other side's camera is on. */
export interface CallConnectionEvents {
  path: (candidate: IceCandidate | null) => void;
  state: (state: CallPathState) => void;
  face: (picture: CallPicture) => void;
}

/** One connection to another device, as the platform makes it. It plays the
 * voice it brings by itself, until `close`. The descriptions it takes and
 * gives are the setup messages' `sdp`. */
export interface CallConnection {
  on: (events: CallConnectionEvents) => void;
  /** The listening side: a description that asks for the other's voice, and
   * for their face with `face`. */
  offer: (asked: { face: boolean }) => Promise<string>;
  /** The listening side: plays the voice it brings, or keeps it silent until
   * told otherwise, with no new setup. */
  voice: (heard: { aloud: boolean }) => void;
  /** The talking side: takes the listener's description, sends `sending`, and
   * gives the answer. */
  answer: (sdp: string, sending: CallSending) => Promise<string>;
  /** The talking side: sends `sending` from now on, with no new setup. */
  send: (sending: CallSending) => Promise<void>;
  /** The talking side: the most the face may take, in bits a second. */
  limit: (bitrate: number) => Promise<void>;
  accept: (sdp: string) => Promise<void>;
  path: (candidate: IceCandidate) => Promise<void>;
  close: () => void;
}

/** What a person sends a room's call from. */
export type CallDevice = 'microphone' | 'camera';

/** What a device does with sound and pictures in a room's call, on its own
 * platform. */
export interface CallMedia {
  /** Whether `device` opens with no question to the person, so the others can
   * connect while it does. Left out by a platform that cannot tell. */
  allowed?: (device: CallDevice) => Promise<boolean>;
  /** Opens the microphone, or says why it did not. `lost` runs if the device
   * takes it back. */
  microphone: (lost: () => void) => Promise<CallVoice | CallRefusal>;
  /** Turns the camera on, or says why it did not. `lost` runs if the device
   * takes it back. Left out by a platform that shows no faces. */
  camera?: (lost: () => void) => Promise<CallCamera | CallRefusal>;
  /** A connection to one other device, through `iceServers`. */
  connect: (iceServers: readonly RTCIceServer[]) => CallConnection;
}
