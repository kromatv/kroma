interface Sub {
  event: string;
  handler: (payload: unknown) => void;
  removed: boolean;
}

interface FakeSource {
  uri: string;
  metadata?: unknown;
}

/** A stand-in for expo-video's player that records what the engine asks of it. */
export class FakeVideoPlayer {
  uri: string;
  currentTime = 0;
  timeUpdateEventInterval = 0;
  playbackRate = 1;
  volume = 1;
  preservesPitch = false;
  availableAudioTracks: { id: string; language?: string | null }[] = [];
  claimed: unknown = null;
  asked: unknown[] = [];
  bufferOptions: unknown = null;
  plays = 0;
  replays = 0;
  pauses = 0;
  released = false;
  replaced: string[] = [];
  showNowPlayingNotification = false;
  panel: unknown = null;
  replaceThrows = false;
  throwOnRead = false;
  subs: Sub[] = [];
  private durationValue = 0;
  private bufferedValue = 0;

  constructor({ uri, metadata }: FakeSource) {
    this.uri = uri;
    this.panel = metadata;
  }

  get audioTrack(): unknown {
    return this.claimed;
  }
  set audioTrack(value: unknown) {
    this.claimed = value;
    this.asked.push(value);
  }
  get duration(): number {
    if (this.throwOnRead) {
      throw new Error('native shared object released');
    }
    return this.durationValue;
  }
  set duration(value: number) {
    this.durationValue = value;
  }
  get bufferedPosition(): number {
    if (this.throwOnRead) {
      throw new Error('native shared object released');
    }
    return this.bufferedValue;
  }
  set bufferedPosition(value: number) {
    this.bufferedValue = value;
  }

  play(): void {
    this.plays += 1;
  }
  replay(): void {
    this.replays += 1;
  }
  pause(): void {
    this.pauses += 1;
  }
  release(): void {
    this.released = true;
  }
  replace(source: FakeSource): void {
    if (this.replaceThrows) {
      throw new Error('will not take a new source');
    }
    this.uri = source.uri;
    this.panel = source.metadata;
    this.currentTime = 0;
    this.replaced.push(source.uri);
  }
  addListener(event: string, handler: (payload: unknown) => void): { remove(): void } {
    const sub: Sub = { event, handler, removed: false };
    this.subs.push(sub);
    return {
      remove: () => {
        sub.removed = true;
      },
    };
  }
  emit(event: string, payload: unknown = {}): void {
    for (const sub of this.subs) {
      if (sub.event === event && !sub.removed) {
        sub.handler(payload);
      }
    }
  }
  emitStale(event: string, payload: unknown = {}): void {
    for (const sub of this.subs) {
      if (sub.event === event) {
        sub.handler(payload);
      }
    }
  }
}

/** Every player the fake `createVideoPlayer` handed out, oldest first. */
export const players: FakeVideoPlayer[] = [];

export function fakeCreateVideoPlayer(source: FakeSource): FakeVideoPlayer {
  const player = new FakeVideoPlayer(source);
  players.push(player);
  return player;
}
