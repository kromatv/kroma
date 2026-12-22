import { FakePeer } from '@kromatv/core/test';
import { vi } from 'vitest';

/** A recorded track a test holds: whether it was stopped, and `end`, which
 * takes it back as the browser does. */
export class FakeTrack {
  readonly kind: string;
  enabled = true;
  stopped = false;
  private ended: (() => void) | null = null;

  constructor(kind = 'audio') {
    this.kind = kind;
  }

  addEventListener(_type: 'ended', listener: () => void): void {
    this.ended = listener;
  }

  stop(): void {
    this.stopped = true;
  }

  end(): void {
    this.ended?.();
  }
}

/** A stream of `tracks`, recorded or put together by the page. */
export class FakeStream {
  readonly id = 'a stream';
  readonly tracks: FakeTrack[];

  constructor(tracks: FakeTrack[] = [new FakeTrack()]) {
    this.tracks = tracks;
  }

  getTracks(): FakeTrack[] {
    return this.tracks;
  }
}

/** The browser's sound context: every one made, the samples its analyser
 * reads, and its closing. */
export class FakeContext {
  static readonly made: FakeContext[] = [];
  samples: number[] = [];
  readonly sources: unknown[] = [];
  readonly close = vi.fn(() => Promise.resolve());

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
}

/** The browser's peer connection, with every one made. */
export class BrowserPeer extends FakePeer {
  static readonly made: BrowserPeer[] = [];

  constructor(config: unknown) {
    super(config);
    BrowserPeer.made.push(this);
  }
}

Object.defineProperty(BrowserPeer.prototype, 'connectionState', { value: 'new' });

/** The browser's audio element: every one made, what it plays, and its
 * playing and pausing. */
export class FakeSpeaker {
  static readonly made: FakeSpeaker[] = [];
  srcObject: unknown = null;
  readonly play = vi.fn(() => Promise.resolve());
  readonly pause = vi.fn();

  constructor() {
    FakeSpeaker.made.push(this);
  }
}

/** A browser on a secure address whose microphone or camera answers
 * `getUserMedia`, with peer connections, sound contexts and audio elements a
 * test reads. */
export function callBrowser(getUserMedia = vi.fn(() => Promise.resolve(new FakeStream()))) {
  for (const made of [FakeContext.made, BrowserPeer.made, FakeSpeaker.made]) {
    made.length = 0;
  }
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('RTCPeerConnection', BrowserPeer);
  vi.stubGlobal('MediaStream', FakeStream);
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
