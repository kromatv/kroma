import { type CallCamera, type CallRefusal, callRefusal } from '@kromatv/core';
import {
  type MediaStream,
  type MediaStreamTrack,
  mediaDevices,
} from '@livekit/react-native-webrtc';
import { PhonePicture } from '#mobile/lib/call/phone-picture';

const FACE = { facingMode: 'user', width: 640, height: 480, frameRate: 30 };

/** The person's camera as the phone records it: `track` is what a connection
 * sends. */
export class PhoneCamera implements CallCamera {
  readonly picture: PhonePicture;
  readonly track: MediaStreamTrack;

  constructor(stream: MediaStream, track: MediaStreamTrack) {
    this.picture = new PhonePicture(stream, track);
    this.track = track;
  }

  stop = (): void => {
    this.track.stop();
    this.picture.stream.release();
  };
}

/** Turns on the phone's front camera, asking the person the first time, or
 * says why it did not: no camera, or a no that the device's settings turn into
 * a yes. `lost` runs if the phone takes it back. */
export async function openPhoneCamera(lost: () => void): Promise<CallCamera | CallRefusal> {
  try {
    const stream = await mediaDevices.getUserMedia({ video: FACE });
    const [track] = stream.getVideoTracks();
    track?.addEventListener('ended', lost);
    return track ? new PhoneCamera(stream, track) : 'missing';
  } catch (error) {
    return callRefusal(error, 'settings');
  }
}
