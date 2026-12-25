/** A Cast device a phone heard on its network. A browser lists none: it opens
 *  its own chooser instead. */
export interface GoogleCastDevice {
  id: string;
  name: string;
  model: string | null;
}

/** One track of the media a TV holds, numbered as the TV numbers it. */
export interface GoogleCastTrack {
  id: number;
  kind: 'text' | 'audio' | 'video';
  name: string | null;
  language: string | null;
}

/** What a TV last reported about the media it plays. */
export interface GoogleCastMediaStatus {
  /** The `itemId` of the load that started it, or null for media another
   *  sender loaded. */
  itemId: string | null;
  state: 'idle' | 'playing' | 'paused' | 'buffering';
  /** Why the player went idle; null while it is not. */
  idleReason: 'finished' | 'error' | 'cancelled' | 'interrupted' | null;
  /** Seconds into the media as loaded: an anchored stream counts from its anchor. */
  positionSec: number;
  durationSec: number | null;
  tracks: GoogleCastTrack[];
  activeTrackIds: number[];
}

/** Everything a sender knows about Google Cast at one moment. A bridge hands
 *  out the same object until something in it changes. */
export interface GoogleCastSnapshot {
  /** Whether a cast control may show: a device is in reach, or the browser's
   *  chooser is what looks for one. */
  available: boolean;
  devices: GoogleCastDevice[];
  /** The device a session is open with, or null. */
  connected: GoogleCastDevice | null;
  media: GoogleCastMediaStatus | null;
}

/** A WebVTT file for the TV to fetch and draw. */
export interface GoogleCastTextTrack {
  id: number;
  url: string;
  name: string;
  language: string | null;
}

/** One title for the Default Media Receiver to play. Every URL is absolute and
 *  carries its own credential: the TV fetches it, not the sender. */
export interface GoogleCastLoad {
  itemId: string;
  url: string;
  contentType: string;
  /** An fMP4 HLS stream, which the receiver has to be told about: it assumes
   *  MPEG-TS segments otherwise. */
  hls: boolean;
  startSec: number;
  durationSec: number | null;
  title: string;
  subtitle: string | null;
  image: string | null;
  textTracks: GoogleCastTextTrack[];
  activeTrackIds: number[];
}

/**
 * A platform's Google Cast sender, at the level the browser's Cast SDK and the
 * phone's share. Everything above it (which stream to load, what the TV's
 * status means for the cast session, saving the resume point) is the same code
 * on every platform.
 */
export interface GoogleCastBridge {
  snapshot(): GoogleCastSnapshot;
  subscribe(listener: () => void): () => void;
  /** Opens a session with `deviceId`, or through the browser's own chooser
   *  when none is given. A browser opens its chooser only from inside the press
   *  that asked for it. Resolves false when no session opened. */
  connect(deviceId?: string): Promise<boolean>;
  /** Stops the TV's playback and closes the session. */
  end(): Promise<void>;
  /** Rejects when the TV could not load it. */
  load(request: GoogleCastLoad): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  seek(positionSec: number): Promise<void>;
  setActiveTracks(ids: number[]): Promise<void>;
}
