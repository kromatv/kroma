import { type CallSending, PeerCallConnection } from '@kromatv/core';
import { BrowserCamera, BrowserPicture } from '#web/shared/lib/call/browser-camera';
import { BrowserVoice } from '#web/shared/lib/call/browser-voice';

/** One connection of a room's call in the browser: it carries one person's
 * voice and face to one listener, and plays the voice it brings through an
 * element of its own until it closes. */
export class BrowserConnection extends PeerCallConnection<MediaStreamTrack, RTCPeerConnection> {
  private readonly speaker = new Audio();

  constructor(iceServers: readonly RTCIceServer[]) {
    super(new RTCPeerConnection({ iceServers: [...iceServers], bundlePolicy: 'max-bundle' }));
  }

  override close(): void {
    super.close();
    this.speaker.pause();
    this.speaker.srcObject = null;
  }

  protected trackOf(sent: CallSending['voice' | 'camera']): MediaStreamTrack | null {
    return sent instanceof BrowserVoice || sent instanceof BrowserCamera ? sent.track : null;
  }

  protected play(track: MediaStreamTrack): void {
    this.speaker.srcObject = new MediaStream([track]);
    this.speaker.play().catch(() => undefined);
  }

  protected picture(track: MediaStreamTrack): BrowserPicture {
    return new BrowserPicture(new MediaStream([track]));
  }
}
