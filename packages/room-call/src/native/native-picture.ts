import type { CallPicture } from '@kromatv/core';
import { MediaStream, type MediaStreamTrack } from '@livekit/react-native-webrtc';

/** A face the phone draws from `track`: the person's own camera, in the
 * `stream` that recorded it, or the one a connection brings. */
export class NativePicture implements CallPicture {
  readonly track: MediaStreamTrack;
  readonly stream: MediaStream;

  constructor(track: MediaStreamTrack, stream = new MediaStream([track])) {
    this.track = track;
    this.stream = stream;
  }

  get id(): string {
    return this.stream.id;
  }
}
