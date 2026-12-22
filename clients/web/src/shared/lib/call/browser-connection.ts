import { type CallVoice, PeerCallConnection } from '@kromatv/core';
import { BrowserVoice } from '#web/shared/lib/call/browser-voice';

/** One connection of a room's call in the browser: it carries one person's
 * voice to one listener, and plays the voice it brings through an element of
 * its own until it closes. */
export class BrowserConnection extends PeerCallConnection<RTCPeerConnection> {
  private readonly speaker = new Audio();

  constructor(iceServers: readonly RTCIceServer[]) {
    super(new RTCPeerConnection({ iceServers: [...iceServers] }));
    this.peer.addEventListener('track', ({ streams }) => this.play(streams));
  }

  override close(): void {
    super.close();
    this.speaker.pause();
    this.speaker.srcObject = null;
  }

  protected send(voice: CallVoice): void {
    if (voice instanceof BrowserVoice) {
      this.peer.addTrack(voice.track, voice.stream);
    }
  }

  private play(streams: readonly MediaStream[]): void {
    this.speaker.srcObject = streams[0] ?? null;
    this.speaker.play().catch(() => undefined);
  }
}
