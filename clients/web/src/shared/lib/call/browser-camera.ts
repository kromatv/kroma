import type { CallCamera, CallPicture, CallRefusal } from '@kromatv/core';
import { type OpenedDevice, openDevice } from '#web/shared/lib/call/browser-devices';

const FACE: MediaTrackConstraints = {
  facingMode: 'user',
  width: { ideal: 480 },
  height: { ideal: 480 },
  frameRate: { ideal: 30, max: 30 },
};

/** A face the browser draws from `stream`: the person's own camera, or the one
 * a connection brings. */
export class BrowserPicture implements CallPicture {
  readonly stream: MediaStream;

  constructor(stream: MediaStream) {
    this.stream = stream;
  }

  get id(): string {
    return this.stream.id;
  }
}

/** The person's camera as the browser records it: `track` is what a connection
 * sends. */
export class BrowserCamera implements CallCamera {
  readonly picture: BrowserPicture;
  readonly track: MediaStreamTrack;

  constructor({ stream, track }: OpenedDevice) {
    this.picture = new BrowserPicture(stream);
    this.track = track;
  }

  stop = (): void => {
    this.track.stop();
  };
}

/** Turns on the browser's camera, the one facing the person, in a square as
 * large as a face tile needs, or says why it did not. `lost` runs if the
 * browser takes it back. */
export function openCamera(lost: () => void): Promise<CallCamera | CallRefusal> {
  return openDevice({ video: FACE }, { from: (opened) => new BrowserCamera(opened), lost });
}
