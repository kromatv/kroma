import { vi } from 'vitest';

/** A recorded track a test holds: whether it was stopped. */
export class FakeTrack {
  stopped = false;

  stop(): void {
    this.stopped = true;
  }
}

/** A recorded stream of `tracks`. */
export class FakeStream {
  readonly tracks: FakeTrack[];

  constructor(tracks: FakeTrack[] = [new FakeTrack()]) {
    this.tracks = tracks;
  }

  getTracks(): FakeTrack[] {
    return this.tracks;
  }

  getAudioTracks(): FakeTrack[] {
    return this.tracks;
  }
}

/** The browser's sound context: every one made, the samples its analyser
 * reads, and whether it closed. */
export class FakeContext {
  static readonly made: FakeContext[] = [];
  samples: number[] = [];
  closed = false;
  readonly sources: unknown[] = [];

  constructor() {
    FakeContext.made.push(this);
  }

  createAnalyser() {
    return {
      fftSize: 0,
      getFloatTimeDomainData: (into: Float32Array) => {
        into.fill(0);
        into.set(this.samples.slice(0, into.length));
      },
    };
  }

  createMediaStreamSource(stream: unknown) {
    this.sources.push(stream);
    return { connect: () => undefined };
  }

  close(): Promise<void> {
    this.closed = true;
    return Promise.resolve();
  }
}

/** The browser's peer connection: every one made, what each was told, and
 * the events it fires. */
export class FakePeer {
  static readonly made: FakePeer[] = [];
  readonly config: unknown;
  readonly listeners = new Map<string, (event: object) => void>();
  readonly described: unknown[] = [];
  readonly added: unknown[][] = [];
  readonly paths: unknown[] = [];
  readonly transceivers: unknown[][] = [];
  connectionState = 'new';
  closed = false;

  constructor(config: unknown) {
    this.config = config;
    FakePeer.made.push(this);
  }

  addEventListener(type: string, listener: (event: object) => void): void {
    this.listeners.set(type, listener);
  }

  addTransceiver(...args: unknown[]): void {
    this.transceivers.push(args);
  }

  addTrack(...args: unknown[]): void {
    this.added.push(args);
  }

  createOffer() {
    return Promise.resolve({ type: 'offer', sdp: 'v=0 offer' });
  }

  createAnswer() {
    return Promise.resolve({ type: 'answer', sdp: 'v=0 answer' });
  }

  setLocalDescription(description: unknown): Promise<void> {
    this.described.push({ local: description });
    return Promise.resolve();
  }

  setRemoteDescription(description: unknown): Promise<void> {
    this.described.push({ remote: description });
    return Promise.resolve();
  }

  addIceCandidate(candidate: unknown): Promise<void> {
    this.paths.push(candidate);
    return Promise.resolve();
  }

  close(): void {
    this.closed = true;
  }

  /** Fires `type` with `event` at the listener the connection added. */
  fire(type: string, event: object = {}): void {
    this.listeners.get(type)?.(event);
  }
}

/** The browser's audio element: every one made, what it plays, and whether it
 * plays. */
export class FakeSpeaker {
  static readonly made: FakeSpeaker[] = [];
  srcObject: unknown = null;
  playing = false;

  constructor() {
    FakeSpeaker.made.push(this);
  }

  play(): Promise<void> {
    this.playing = true;
    return Promise.resolve();
  }

  pause(): void {
    this.playing = false;
  }
}

/** A browser on a secure address whose microphone answers `getUserMedia`,
 * with peer connections, sound contexts and audio elements a test reads. */
export function callBrowser(getUserMedia = vi.fn(() => Promise.resolve(new FakeStream()))) {
  for (const made of [FakeContext.made, FakePeer.made, FakeSpeaker.made]) {
    made.length = 0;
  }
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('RTCPeerConnection', FakePeer);
  vi.stubGlobal('Audio', FakeSpeaker);
  return getUserMedia;
}

/** The one of `made` a test expects, or a failure naming what is missing. */
export function only<T>(made: readonly T[], what: string): T {
  const [first] = made;
  if (!first || made.length > 1) {
    throw new Error(`expected one ${what}, found ${made.length}`);
  }
  return first;
}
