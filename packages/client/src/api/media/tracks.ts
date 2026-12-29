import { z } from 'zod';
import { EditionId, MediaFileId } from './ids';

/** The HDR system a stream carries. Each has its own client support, so a device
 * that renders HDR10 and one that also renders Dolby Vision are not the same
 * device. */
export const HdrFormat = z.enum(['hdr10', 'hdr10Plus', 'dolbyVision', 'hlg']);
export type HdrFormat = z.infer<typeof HdrFormat>;

/** Colour signalling in the container's own spelling (`bt2020`, `smpte2084`,
 * `bt709`, ...), which is what a client is matched against. */
export const ColorInfo = z.object({
  primaries: z.string().nullish(),
  transfer: z.string().nullish(),
  matrix: z.string().nullish(),
});
export type ColorInfo = z.infer<typeof ColorInfo>;

/** `hdr` is what a client that predates `hdrFormat` reads: true for any variant,
 * and still true where the variant itself was never recorded, so `hdr` without
 * `hdrFormat` means "HDR, variant unknown" and never SDR. */
export const VideoTrack = z.object({
  codec: z.string(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  hdr: z.boolean(),
  bitDepth: z.number().nullable(),
  hdrFormat: HdrFormat.nullish(),
  dolbyVisionProfile: z.number().nullish(),
  color: ColorInfo.nullish(),
});
export type VideoTrack = z.infer<typeof VideoTrack>;

/** One audio track. `region` is the dub's region when the file says which
 * (`CA` for a Québec dub, `FR` for a France one), from its tag or its title. */
export const AudioTrack = z.object({
  index: z.number(),
  codec: z.string(),
  channels: z.number().nullable(),
  language: z.string().nullable(),
  title: z.string().nullish(),
  default: z.boolean(),
  region: z.string().nullish(),
});
export type AudioTrack = z.infer<typeof AudioTrack>;

export const AudioVerdict = z.enum(['ok', 'highDynamics', 'quietDialog']);
export type AudioVerdict = z.infer<typeof AudioVerdict>;

/** EBU R128 loudness measurement of an item's default audio track: `lufsI` and
 * `dialogLufs` in LUFS, `lra` in LU, `truePeak` in dBTP. */
export const AudioAnalysis = z.object({
  lufsI: z.number(),
  lra: z.number(),
  truePeak: z.number(),
  dialogLufs: z.number().nullish(),
  verdict: AudioVerdict,
});
export type AudioAnalysis = z.infer<typeof AudioAnalysis>;

export const SubtitleTrack = z.object({
  language: z.string().nullable(),
  codec: z.string(),
  title: z.string().nullish(),
  forced: z.boolean().optional(),
  pictures: z.boolean().optional(),
});
export type SubtitleTrack = z.infer<typeof SubtitleTrack>;

/** What is on screen from one moment to the next one named, or to `until` where
 * that comes sooner, in milliseconds since the film began. Each picture is a PNG
 * in base64 with its place on a frame of `screen` pixels, which is laid over the
 * film at `ratio`, its width over its height. */
export const ShownPictures = z.object({
  from: z.number(),
  until: z.number().optional(),
  screen: z.tuple([z.number().positive(), z.number().positive()]),
  ratio: z.number().positive(),
  pictures: z.array(
    z.object({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number(),
      png: z.string(),
    }),
  ),
});
export type ShownPictures = z.infer<typeof ShownPictures>;

/** A stretch of a subtitle track made of pictures, in the order of the film. */
export const SubtitlePictures = z.object({ shown: z.array(ShownPictures) });
export type SubtitlePictures = z.infer<typeof SubtitlePictures>;

/** What both a logical item and one of its files carry about the bytes on disk. */
export const Tracks = z.object({
  container: z.string(),
  durationMs: z.number().nullable(),
  relPath: z.string().nullable(),
  video: VideoTrack.nullable(),
  audio: AudioTrack.nullable(),
  audioTracks: z.array(AudioTrack),
  subtitles: z.array(SubtitleTrack),
});

/** One physical file backing a logical [`MediaItem`]. `id` is a `short_hash` of
 * the absolute path, not a media-item id. `unreadable` carries ffprobe's reason
 * the container would not open, which is not the same as `probed: false`: one is
 * a broken file, the other is a file nothing has looked at yet. */
export const MediaFile = Tracks.extend({
  id: MediaFileId,
  size: z.number().nullable(),
  edition: z.string().nullish(),
  probed: z.boolean(),
  unreadable: z.string().nullish(),
  editionId: EditionId.nullish(),
});
export type MediaFile = z.infer<typeof MediaFile>;

/** One named cut of a title: its own runtime, its own content. Two files of one
 * cut at different fidelities are two media files of THIS, never two editions.
 * `name` is absent for the one unnamed edition a single-cut title has. */
export const Edition = z.object({
  id: EditionId,
  name: z.string().nullish(),
  durationMs: z.number().nullish(),
});
export type Edition = z.infer<typeof Edition>;

export const MarkerKind = z.enum(['intro', 'credits']);
export type MarkerKind = z.infer<typeof MarkerKind>;

export const Marker = z.object({
  kind: MarkerKind,
  startMs: z.number(),
  endMs: z.number(),
});
export type Marker = z.infer<typeof Marker>;

/** One chapter of the file a title plays, as the file itself cuts it. `title`
 * is absent when the file names none. */
export const Chapter = z.object({
  startMs: z.number(),
  endMs: z.number(),
  title: z.string().nullish(),
});
export type Chapter = z.infer<typeof Chapter>;

export const ChapterList = z.object({ chapters: z.array(Chapter) });

/** Server-side loudness-filter variant of the HLS master (night-mode volume
 * leveling for engines with no local audio DSP, e.g. Tizen AVPlay). The names
 * match the client Web Audio compressor modes; either one forces the AAC
 * transcode (a stream copy cannot be filtered), superseding `aac`. */
export const HlsAudioFilter = z.enum(['standard', 'night']);
export type HlsAudioFilter = z.infer<typeof HlsAudioFilter>;

/** Scrub-bar preview "storyboard": one sprite sheet of evenly-spaced thumbnails
 * plus the geometry needed to map a cursor time → a tile (YouTube-style hover
 * preview). Generated once per file by the server and cached on disk. */
export const StoryboardManifest = z.object({
  url: z.string(),
  interval: z.number(),
  tileW: z.number(),
  tileH: z.number(),
  cols: z.number(),
  rows: z.number(),
  count: z.number(),
  duration: z.number(),
});
export type StoryboardManifest = z.infer<typeof StoryboardManifest>;
