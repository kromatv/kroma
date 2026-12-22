import type { IceCandidate } from '@kromatv/client/together';
import { z } from 'zod';
import type { CallConnection, CallConnectionEvents, CallVoice } from './call-media';

/** A network path as a W3C peer connection names it. */
export interface PeerPath {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

/** A setup description: what one side offers, or the other's answer. */
export interface PeerDescription {
  type: 'offer' | 'answer';
  sdp: string;
}

/** The part of a W3C `RTCPeerConnection` a call drives: the browser's, or the
 * one a phone's WebRTC module makes. */
export interface CallPeer {
  readonly connectionState: string;
  addEventListener(
    type: 'icecandidate',
    listener: (event: { candidate: PeerPath | null }) => void,
  ): void;
  addEventListener(type: 'connectionstatechange', listener: () => void): void;
  addTransceiver(kind: 'audio', init: { direction: 'recvonly' }): unknown;
  createOffer(): Promise<unknown>;
  createAnswer(): Promise<unknown>;
  setLocalDescription(description: PeerDescription): Promise<void>;
  setRemoteDescription(description: PeerDescription): Promise<void>;
  addIceCandidate(candidate: IceCandidate): Promise<void>;
  close(): void;
}

const Described = z.object({ sdp: z.string().optional() });

function pathOf({ candidate, sdpMid, sdpMLineIndex, usernameFragment }: PeerPath): IceCandidate {
  return { candidate, sdpMid, sdpMLineIndex, usernameFragment };
}

/** One connection of a room's call over a W3C peer connection: it carries one
 * person's voice to one listener. A platform adds how its voice is sent
 * ({@link PeerCallConnection.send}), and how the voice it brings is played
 * when the peer does not play it by itself. */
export abstract class PeerCallConnection<P extends CallPeer> implements CallConnection {
  protected readonly peer: P;

  protected constructor(peer: P) {
    this.peer = peer;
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
    return this.describe('offer', await this.peer.createOffer());
  }

  async answer(sdp: string, voice: CallVoice): Promise<string> {
    await this.peer.setRemoteDescription({ type: 'offer', sdp });
    this.send(voice);
    return this.describe('answer', await this.peer.createAnswer());
  }

  async accept(sdp: string): Promise<void> {
    await this.peer.setRemoteDescription({ type: 'answer', sdp });
  }

  async path(candidate: IceCandidate): Promise<void> {
    await this.peer.addIceCandidate(candidate);
  }

  close(): void {
    this.peer.close();
  }

  /** Sends `voice` to the listener, when this platform recorded it. */
  protected abstract send(voice: CallVoice): void;

  private async describe(type: PeerDescription['type'], made: unknown): Promise<string> {
    const { sdp = '' } = Described.parse(made);
    await this.peer.setLocalDescription({ type, sdp });
    return sdp;
  }
}
