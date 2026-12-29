import type { ColorValue } from '#ui/core';
import type { PlayerAudioTrack } from './media-types';

/**
 * The unified player contract. ONE `<Player>` chrome (packages/ui/src/player)
 * serves both web and TV; each platform provides a `PlayerController` that
 * adapts its engine hook (web `useVideoPlayback`, TV `useDirectPlayback`) plus
 * its app-level state (subtitle selection, generation, resume...) to this shape.
 * The chrome never talks to an engine directly, only through the controller.
 */

/**
 * Per-platform capability flags. A `false` flag removes BOTH the cluster button
 * AND its D-pad focus stop, so there is never a dead button or a trapped focus
 * (see `usePlayerNav`). Everything else is common to every platform.
 */
export interface PlayerFlags {
  /** Volume slider + mute (web). TV delegates volume to the set / amp remote. */
  volume: boolean;
  /** Picture-in-Picture: the browser's floating window on the web, the system's
   *  on a television whose player can hand its picture over. */
  pip: boolean;
  /** Fullscreen toggle (web). A TV is already fullscreen. */
  fullscreen: boolean;
  /** "Play this on another screen". Set by the senders (web, and the phone if
   *  it ever adopts this chrome) and only while one is in reach: a live
   *  receiver, or an AirPlay screen the shell lists beside them. A TV is the
   *  screen a film is cast TO, never from. */
  cast?: boolean;
  /** A fine pointer drives the chrome (reveal-on-move). Off on TVs: a Samsung /
   *  magic-remote cursor emits phantom `pointermove` events that would otherwise
   *  keep the chrome (title + controls) revealed forever instead of auto-hiding. */
  pointer: boolean;
  /** Left and Right seek wherever the chrome is (web, YouTube's keys). Off on
   *  the 10-foot app, where the arrows walk the controls. */
  arrowSeek: boolean;
  /** The subtitle and audio-track pickers. Default on; off for a clip with one
   *  sound and no subtitles, such as a trailer. */
  tracks?: boolean;
  /** The glow the picture casts into the stage it leaves empty, and its setting.
   *  Drawn only over an in-page `<video>`, the one surface the page can read. */
  ambient?: boolean;
  /** Mounts the picture before the controls, which come as soon as the device
   *  has time, so the film is asked for first. On for a slow television. */
  pictureFirst?: boolean;
}

export const WEB_FLAGS: PlayerFlags = {
  volume: true,
  pip: true,
  fullscreen: true,
  pointer: true,
  arrowSeek: true,
  ambient: true,
};
export const TV_FLAGS: PlayerFlags = {
  volume: false,
  pip: false,
  fullscreen: false,
  pointer: false,
  arrowSeek: false,
  pictureFirst: true,
};

/** Why the player asked to be closed: `close` is the chrome's own back control,
 *  `back` the remote's Back button (and the key a browser TV shell delivers it
 *  as), `stop` the remote's Stop media key, `ended` the film running out with
 *  nothing to offer after it. */
export type PlayerCloseReason = 'close' | 'back' | 'stop' | 'ended';

export interface PlayerCloseDetails {
  reason: PlayerCloseReason;
}

/** A subtitle track as the chrome needs it (embedded, downloaded or AI-made). */
export interface PlayerSub {
  index: number;
  language: string | null;
  /** Human label (AI tracks carry their own; else derived from the language). */
  label?: string | null;
  /** The track's own name as the file spells it (`SDH`, `Forced`, `Commentary`),
   *  drawn after the language so two tracks of one language are told apart. */
  title?: string | null;
  codec: string;
  /** Where the renderer reads the track: a WebVTT, or what `pictures` says. */
  url?: string | null;
  /** The track is the pictures of a disc: the seconds of the film each of its files
   *  holds, `{nth}` in `url` standing for which one. */
  pictures?: number;
  /** AI-generated (Whisper / translate) track, drawn with the violet badge. */
  ai?: boolean;
  /** false = a track nothing here can draw → disabled. */
  selectable: boolean;
  /** Deletable generated-track id (present only for AI tracks). */
  subId?: string | null;
}

/** Volume-normalizer modes (§7). `night` clamps loud peaks hard. */
export type AudioFilterMode = 'off' | 'standard' | 'night' | 'boost';

/** A quality option (§5 Settings). The server is remux-only, so this reflects
 *  the SOURCE (one honest "Auto · <source>" entry) rather than a fake ladder. */
export interface PlayerQuality {
  id: string;
  label: string;
  /** Second line under the label, for what the entry actually does. */
  note?: string;
}

/** One chapter segment on the progress bar (§1). */
export interface Chapter {
  startMs: number;
  endMs: number;
  /** Absent or empty when the file names none: the bar then calls it after its
   *  kind or its number. */
  title?: string | null;
  /** The intro and the credits are drawn and named as such. */
  kind?: 'intro' | 'credits' | 'chapter';
}

/** One live numeric series for the stats panel's charts. `value` is the
 * instantaneous sample the panel appends to its own rolling history; `display`
 * is the already-formatted current value shown beside the graph. */
export interface PlayerMeter {
  /** Stable id keying the panel's per-series history (never localized). */
  key: string;
  /** Localized row label. */
  label: string;
  /** Instantaneous numeric sample (the chart is auto-scaled to its window). */
  value: number;
  /** Formatted current value, e.g. "8.20 Mb/s". */
  display: string;
  /** Stroke colour for the trace (CSS colour). Defaults to the series palette
   *  slot for this meter's position, which is what a builder should usually let
   *  happen - the palette is validated as a set. */
  color?: ColorValue;
  /**
   * Meters sharing a `chart` id are drawn on ONE axis, in the order given.
   *
   * Only ever group meters that share a UNIT. Two scales on one axis invent a
   * crossover that is not in the data, which is why buffer (seconds) has its own
   * chart while bandwidth and bitrate (both kb/s) share one - there, the gap
   * between them IS the diagnostic. A meter that names no chart gets its own.
   */
  chart?: string;
  /**
   * Localized heading for a shared chart, set on its FIRST meter.
   *
   * Without one the chart heads itself with its series' labels joined, which is
   * honest but runs long the moment there are two of them ("Bandwidth est. ·
   * Stream bitrate" truncates in the space available). A pair that shares an axis
   * usually has a name covering both - throughput, for these two.
   */
  chartLabel?: string;
  /**
   * A horizontal reference line, in the series' own unit: the level at which the
   * number stops being healthy. Without one an auto-scaled trace says how a
   * value is MOVING but never whether it is fine, which is the question a
   * diagnostics panel is open to answer.
   */
  reference?: { value: number; label: string };
  /**
   * Fill the region between this meter and the next one in the same chart.
   * Set on the upper series of a capacity/demand pair (bandwidth over bitrate):
   * while the band is open there is slack, and when it closes the stream stalls.
   */
  band?: boolean;
}

/** Live "stats for nerds" snapshot (§9). All optional: TV fills what it can. */
export interface PlayerStats {
  resolution?: string;
  videoCodec?: string;
  fps?: string;
  dropped?: string;
  audioFormat?: string;
  bitrate?: string;
  buffer?: string;
  mode?: string;
  /** Platform-specific rows, already localized. `group` sorts them into titled
   *  blocks in the panel - the web reports twenty of these, and twenty rows in
   *  one list is a wall. Rows with no group stay with the headline fields, so a
   *  builder that names none renders exactly as it always did. */
  extra?: { label: string; value: string; group?: string }[];
  /** Live numeric series, drawn as charts above the text rows. Meters sharing a
   *  `chart` id land on one axis; see PlayerMeter. */
  meters?: PlayerMeter[];
}

/** The video surface kind the controller drives. `video` = an in-page element,
 *  `vlc` = the libVLC texture the Android shell mounts; `avplay` and `mpv`
 *  render to a native plane BEHIND a transparent page. */
export type PlayerSurface = 'video' | 'avplay' | 'mpv' | 'vlc';

/** A video-plane rectangle in viewport FRACTIONS [0,1] (`x,y` = top-left corner,
 *  `w,h` = size). Used to shrink a NATIVE plane (AVPlay / mpv) into the settings
 *  card - those can't be transformed like a surface the chrome lays out. */
export interface PlaneRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Everything the shared chrome reads or drives. Values marked "(web)" are no-ops
 * / stable falses on TV (their flag is off, so the chrome never surfaces them).
 */
export interface PlayerController {
  cur: number;
  dur: number;
  bufEnd: number | null;
  /** Pending scrub target while dragging / D-pad seeking; null when settled. */
  seekPreview: number | null;
  /** Any value that CHANGES when a re-anchored stream opens. */
  anchor?: unknown;

  playing: boolean;
  waiting: boolean;
  /** What the wait is on, where the engine can tell: `loading` until the frame
   *  asked for arrives, `buffering` when a playing film ran out of data. */
  waitReason?: 'loading' | 'buffering';
  ready: boolean;
  /** Already-localized warning/error string, or null. */
  error: string | null;
  /** The line under {@link error}: what the viewer can do about it. Null when
   *  the headline says everything there is to say. */
  errorHint?: string | null;
  /** Bumps once each time playback reaches the natural end (autoplay trigger). */
  endedNonce: number;
  surface: PlayerSurface;
  /** The picture's display ratio (width / height), once the media declares one.
   *  Left out while unknown, and then the surface fills the stage rather than
   *  hugging its own shape. */
  aspect?: number;

  togglePlay: () => void;
  /** Seek to an absolute position (seconds). */
  seekTo: (abs: number) => void;
  /** Relative skip (seconds); negative = back. */
  skip: (delta: number) => void;

  // Scrub gesture, in absolute seconds, for the pointer and the D-pad.
  scrubPreview: (abs: number | null) => void;
  scrubCommit: () => void;
  /** Where a cursor over the seek bar points before it presses, `null` once it leaves. */
  scrubAim?: (abs: number | null) => void;

  /** [0, volumeMax]. Above 1 the platform boosts the track past the element's
   *  own ceiling (web: a Web Audio gain behind the <video>). */
  volume: number;
  /** The loudest `setVolume` accepts. 1 without a boost path; the web reports
   *  2 once Web Audio is available. The slider draws its 100% notch from it. */
  volumeMax?: number;
  muted: boolean;
  setVolume: (v: number) => void;
  toggleMute: () => void;

  rate: number;
  setRate: (r: number) => void;
  /** Whether `setRate` changes anything here; the speed row hides when false.
   *  Left out, the row shows. */
  rateSupported?: boolean;

  audioTracks: PlayerAudioTrack[];
  audioIndex: number;
  setAudio: (index: number) => void;

  subtitles: PlayerSub[];
  subtitleIndex: number | null;
  setSubtitle: (index: number | null) => void;
  markSubtitleFailed?: (index: number) => void;

  qualities: PlayerQuality[];
  qualityId: string;
  setQuality: (id: string) => void;

  // The engine picker. Absent on a platform without one, which hides its row.
  engines?: PlayerQuality[];
  engineId?: string;
  setEngine?: (id: string) => void;

  audioFilter: AudioFilterMode;
  setAudioFilter: (mode: AudioFilterMode) => void;
  audioFilterSupported: boolean;

  pipActive: boolean;
  togglePip: () => void;
  fullscreen: boolean;
  toggleFullscreen: () => void;

  /** Resize the NATIVE video plane (TV: AVPlay / mpv / ExoPlayer) to a
   *  fraction-rect, or `null` for fullscreen. Lets the chrome shrink the plane
   *  into the settings card (YouTube-style), since a hardware plane behind the
   *  page can't be CSS-transformed. Absent for an in-page <video> surface, which
   *  the chrome shrinks with a CSS transform. */
  setPlaneRect?: (rect: PlaneRect | null) => void;

  getStats: () => PlayerStats;
}
