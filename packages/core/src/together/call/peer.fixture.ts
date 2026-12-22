import { vi } from 'vitest';
import type { PeerSendParameters } from './peer-call-connection';

/** A track a test connection carries. */
export interface FakeTrackKind {
  readonly kind: string;
  enabled: boolean;
}

/** What sends one kind of track in a test connection: the track it was given
 * last, and how it was told to encode it. */
export class FakeSender {
  track: unknown = null;
  parameters: PeerSendParameters = { encodings: [{}] };
  readonly getStats = vi.fn(() => Promise.resolve(new Map<string, unknown>()));

  replaceTrack = vi.fn((track: unknown): Promise<void> => {
    this.track = track;
    return Promise.resolve();
  });

  getParameters(): PeerSendParameters {
    return structuredClone(this.parameters);
  }

  setParameters(parameters: PeerSendParameters): Promise<void> {
    this.parameters = parameters;
    return Promise.resolve();
  }
}

/** One kind of track a test connection carries. */
export class FakeTransceiver {
  direction = 'recvonly';
  readonly sender = new FakeSender();
  readonly receiver: { track: FakeTrackKind };

  constructor(kind: string) {
    this.receiver = { track: { kind, enabled: true } };
  }
}

/** A W3C peer connection a test drives: what it was told, and `fire`, which
 * brings an event to whoever listens. A description from the other side that
 * asks for `asked` makes one transceiver for each. */
export class FakePeer {
  readonly config: unknown;
  asked = ['audio', 'video'];
  connectionState = 'new';
  closed = false;
  answer = 'v=0 answer';
  readonly transceivers: FakeTransceiver[] = [];
  readonly asking: unknown[][] = [];
  readonly setLocalDescription = vi.fn((_description: unknown) => Promise.resolve());
  readonly addIceCandidate = vi.fn((_candidate: unknown) => Promise.resolve());
  readonly setRemoteDescription = vi.fn((_description: unknown) => {
    this.transceivers.push(...this.asked.map((kind) => new FakeTransceiver(kind)));
    return Promise.resolve();
  });
  private readonly listeners = new Map<string, (event: object) => void>();

  constructor(config?: unknown) {
    this.config = config;
  }

  addEventListener(type: string, listener: (event: never) => void): void {
    this.listeners.set(type, (event) => Reflect.apply(listener, null, [event]));
  }

  addTransceiver(...args: unknown[]): void {
    this.asking.push(args);
  }

  getTransceivers(): FakeTransceiver[] {
    return this.transceivers;
  }

  /** What sends `kind` once the other side asked for it. */
  sends(kind: string): FakeSender {
    const found = this.transceivers.find(({ receiver }) => receiver.track.kind === kind);
    if (!found) {
      throw new Error(`nothing sends ${kind}`);
    }
    return found.sender;
  }

  createOffer() {
    return Promise.resolve({ type: 'offer', sdp: 'v=0 offer' });
  }

  createAnswer() {
    return Promise.resolve({ type: 'answer', sdp: this.answer });
  }

  close(): void {
    this.closed = true;
  }

  fire(type: string, event: object = {}): void {
    this.listeners.get(type)?.(event);
  }
}
