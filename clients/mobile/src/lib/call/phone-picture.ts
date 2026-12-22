import type { CallPicture } from '@kromatv/core';
import type { MediaStream } from '@livekit/react-native-webrtc';

/** A face the phone draws from `stream`: the person's own camera, or the one
 * a connection brings. */
export class PhonePicture implements CallPicture {
  readonly stream: MediaStream;

  constructor(stream: MediaStream) {
    this.stream = stream;
  }

  get id(): string {
    return this.stream.id;
  }
}
