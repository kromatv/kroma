import type { IceCandidate } from '@kromatv/client/together';
import type { CallConnection, CallConnectionEvents, CallVoice } from '@kromatv/core';
import { BrowserVoice } from '#web/shared/lib/call/browser-voice';

function pathOf(candidate: RTCIceCandidate): IceCandidate {
  const { sdpMid, sdpMLineIndex, usernameFragment } = candidate;
  return { candidate: candidate.candidate, sdpMid, sdpMLineIndex, usernameFragment };
}

/** One connection of a room's call in the browser: it carries one person's
 * voice to one listener, and plays the voice it brings through an element of
 * its own until it closes. */
export class BrowserConnection implements CallConnection {
  private readonly peer: RTCPeerConnection;
  private readonly speaker = new Audio();

  constructor(iceServers: readonly RTCIceServer[]) {
    this.peer = new RTCPeerConnection({ iceServers: [...iceServers] });
    this.peer.addEventListener('track', ({ streams }) => this.play(streams));
  }

  on({ path, failed }: CallConnectionEvents): void {
    this.peer.addEventListener('icecandidate', ({ candidate }) =>
      path(candidate ? pathOf(candidate) : null),
    );
    this.peer.addEventListener('connectionstatechange', () => {
      if (this.peer.connectionState === 'failed') {
        failed();
      }
    });
  }

  async offer(): Promise<string> {
    this.peer.addTransceiver('audio', { direction: 'recvonly' });
    return this.describe(await this.peer.createOffer());
  }

  async answer(sdp: string, voice: CallVoice): Promise<string> {
    await this.peer.setRemoteDescription({ type: 'offer', sdp });
    if (voice instanceof BrowserVoice) {
      this.peer.addTrack(voice.track, voice.stream);
    }
    return this.describe(await this.peer.createAnswer());
  }

  async accept(sdp: string): Promise<void> {
    await this.peer.setRemoteDescription({ type: 'answer', sdp });
  }

  async path(candidate: IceCandidate): Promise<void> {
    await this.peer.addIceCandidate(candidate);
  }

  close(): void {
    this.peer.close();
    this.speaker.pause();
    this.speaker.srcObject = null;
  }

  private async describe(description: RTCSessionDescriptionInit): Promise<string> {
    await this.peer.setLocalDescription(description);
    return description.sdp ?? '';
  }

  private play(streams: readonly MediaStream[]): void {
    this.speaker.srcObject = streams[0] ?? null;
    this.speaker.play().catch(() => undefined);
  }
}
