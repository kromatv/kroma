import type { CallPicture } from '@kromatv/core';
import type { MediaStream, MediaStreamTrack } from '@livekit/react-native-webrtc';

/** A face the phone draws from the `track` of `stream`: the person's own
 * camera, or the one a connection brings. */
export class PhonePicture implements CallPicture {
  readonly stream: MediaStream;
  readonly track: MediaStreamTrack;

  constructor(stream: MediaStream, track: MediaStreamTrack) {
    this.stream = stream;
    this.track = track;
  }

  get id(): string {
    return this.stream.id;
  }
}
