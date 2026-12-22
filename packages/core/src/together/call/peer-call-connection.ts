import type { IceCandidate } from '@kromatv/client/together';
import { z } from 'zod';
import type {
  CallConnection,
  CallConnectionEvents,
  CallPathState,
  CallPicture,
  CallSending,
} from './call-media';
import { sharpFromTheStart } from './sharp-start';

const FRAMES_A_SECOND = 30;
const NO_STREAM = 'msid:- ';
const ONE_STREAM = 'msid:call ';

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

/** The part of a W3C `MediaStreamTrack` a call drives: one that is not
 * `enabled` plays nothing. */
export interface PeerTrack {
  readonly kind: string;
  enabled: boolean;
}

/** How a sender encodes what it sends, as a W3C sender's parameters name
 * it. */
export interface PeerSendParameters {
  encodings: { maxBitrate?: number | null; maxFramerate?: number | null }[];
}

/** The part of a W3C `RTCRtpSender` a call drives, for tracks of `T`. */
export interface PeerSender<T> {
  replaceTrack(track: T | null): Promise<void>;
  getParameters(): PeerSendParameters;
  setParameters(parameters: PeerSendParameters): Promise<void>;
  getStats(): Promise<unknown>;
}

/** The part of a W3C `RTCRtpTransceiver` a call drives, for tracks of `T`. */
export interface PeerTransceiver<T> {
  direction: string;
  readonly receiver: { readonly track: { readonly kind: string } | null };
  readonly sender: PeerSender<T>;
}

/** The part of a W3C `RTCPeerConnection` a call drives, for tracks of `T`:
 * the browser's, or the one a phone's WebRTC module makes. */
export interface CallPeer<T> {
  readonly connectionState: string;
  addEventListener(
    type: 'icecandidate',
    listener: (event: { candidate: PeerPath | null }) => void,
  ): void;
  addEventListener(type: 'connectionstatechange', listener: () => void): void;
  addEventListener(type: 'track', listener: (event: { track: T | null }) => void): void;
  addTransceiver(kind: 'audio' | 'video', init: { direction: 'recvonly' }): unknown;
  getTransceivers(): PeerTransceiver<T>[];
  createOffer(): Promise<unknown>;
  createAnswer(): Promise<unknown>;
  setLocalDescription(description: PeerDescription): Promise<void>;
  setRemoteDescription(description: PeerDescription): Promise<void>;
  addIceCandidate(candidate: IceCandidate): Promise<void>;
  close(): void;
}

/** What a call sends in one kind of track. */
type Sent = CallSending['voice'] | CallSending['camera'];

const Described = z.object({ sdp: z.string().optional() });

const STATES: Partial<Record<string, CallPathState>> = {
  connected: 'up',
  disconnected: 'broken',
  failed: 'failed',
};

function pathOf({ candidate, sdpMid, sdpMLineIndex, usernameFragment }: PeerPath): IceCandidate {
  return { candidate, sdpMid, sdpMLineIndex, usernameFragment };
}

/** One connection of a room's call over a W3C peer connection: it carries one
 * person's voice and face to one listener. The listener asks from the start
 * for all it takes, so a microphone or a camera that turns on or off later changes
 * what is sent with no new setup. The answer names both as one stream, so the
 * lips keep in step with the voice. A platform adds how its own recordings are
 * sent ({@link PeerCallConnection.trackOf}), how a voice is played, and what
 * draws a face. */
export abstract class PeerCallConnection<
  T extends PeerTrack,
  P extends CallPeer<T> = CallPeer<T>,
> implements CallConnection {
  protected readonly peer: P;
  private brought: T | null = null;
  private aloud = true;

  constructor(peer: P) {
    this.peer = peer;
  }

  on({ path, state, face }: CallConnectionEvents): void {
    this.peer.addEventListener('icecandidate', ({ candidate }) =>
      path(candidate ? pathOf(candidate) : null),
    );
    this.peer.addEventListener('connectionstatechange', () => {
      const now = STATES[this.peer.connectionState];
      if (now) {
        state(now);
      }
    });
    this.peer.addEventListener('track', ({ track }) => {
      if (track?.kind === 'video') {
        face(this.picture(track));
      } else if (track) {
        this.play(track);
        this.brought = track;
        this.voice({ aloud: this.aloud });
      }
    });
  }

  voice({ aloud }: { aloud: boolean }): void {
    this.aloud = aloud;
    if (this.brought) {
      this.brought.enabled = aloud;
    }
  }

  async offer({ face }: { face: boolean }): Promise<string> {
    this.peer.addTransceiver('audio', { direction: 'recvonly' });
    if (face) {
      this.peer.addTransceiver('video', { direction: 'recvonly' });
    }
    return this.describe('offer', await this.peer.createOffer());
  }

  async answer(sdp: string, sending: CallSending): Promise<string> {
    await this.peer.setRemoteDescription({ type: 'offer', sdp: sharpFromTheStart(sdp) });
    for (const transceiver of this.peer.getTransceivers()) {
      transceiver.direction = 'sendonly';
    }
    await this.send(sending);
    const answer = await this.describe('answer', await this.peer.createAnswer());
    return answer.replaceAll(NO_STREAM, ONE_STREAM);
  }

  async send({ voice, camera }: CallSending): Promise<void> {
    await this.sender('audio')?.replaceTrack(this.trackOf(voice));
    await this.sender('video')?.replaceTrack(this.trackOf(camera));
  }

  async limit(bitrate: number): Promise<void> {
    const sender = this.sender('video');
    if (!sender) {
      return;
    }
    const parameters = sender.getParameters();
    for (const encoding of parameters.encodings) {
      encoding.maxBitrate = bitrate;
      encoding.maxFramerate = FRAMES_A_SECOND;
    }
    await sender.setParameters(parameters);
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

  /** The track of a recording this platform made, or null for none. */
  protected abstract trackOf(sent: Sent): T | null;

  /** Plays the voice `track` brings until the connection closes. */
  protected abstract play(track: T): void;

  /** What this platform draws the face `track` brings from. */
  protected abstract picture(track: T): CallPicture;

  /** What sends the sound or the picture, once the listener's offer named
   * it. */
  protected sender(kind: 'audio' | 'video'): PeerSender<T> | undefined {
    const found = this.peer.getTransceivers().find(({ receiver }) => receiver.track?.kind === kind);
    return found?.sender;
  }

  private async describe(type: PeerDescription['type'], made: unknown): Promise<string> {
    const { sdp = '' } = Described.parse(made);
    await this.peer.setLocalDescription({ type, sdp });
    return sdp;
  }
}
