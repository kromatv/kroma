import type { MediaFile, MediaItem } from '@kromatv/client/media';
import type { MessageKey, TVars } from '@kromatv/i18n';
import { capabilities, type FrameSize, type PlaybackCapabilities } from './capabilities';

export interface DirectPlayVerdict {
  canDirectPlay: boolean;
  messageKey: MessageKey;
  messageVars?: TVars;
  /** A second line, where knowing WHY leaves the viewer with something to do
   * about it. Shares `messageVars` with the line above. */
  hintKey?: MessageKey;
}

/** A picture larger than the decoder that would have to draw it. */
export interface FrameOverrun {
  frame: FrameSize;
  limit: FrameSize;
}

/**
 * The decoder ceiling this item's picture is over, or null when it fits or the
 * device never declared one. Distinct from every other reason a title will not
 * direct-play, because it is the one no fallback answers: another engine decodes
 * the same frame, and the server only repackages it. The picture has to shrink,
 * which nothing on the playback path does.
 */
export function beyondDecoder(
  item: MediaItem,
  caps: PlaybackCapabilities = capabilities(),
): FrameOverrun | null {
  const frame = pictureOf(item);
  const limit = caps.frameLimits?.[codecOf(item)];
  if (!frame || !limit) {
    return null;
  }
  return frame.width > limit.width || frame.height > limit.height ? { frame, limit } : null;
}

function pictureOf({ video }: MediaItem): FrameSize | null {
  return video?.width == null || video.height == null
    ? null
    : { width: video.width, height: video.height };
}

// Largest first. A frame takes the first tier it reaches, a ceiling the first that fits in it.
const TIERS: ReadonlyArray<readonly [string, FrameSize]> = [
  ['4K', { width: 3840, height: 2160 }],
  ['1440p', { width: 2560, height: 1440 }],
  ['1080p', { width: 1920, height: 1080 }],
  ['720p', { width: 1280, height: 720 }],
] as const;

const SMALLEST = '480p';

const H264 = 'h264';

/** What a probed stream's codec reads as when nothing could name it. A stream
 *  KROMA cannot name is never direct-played, because that would be a guess that
 *  the client renders what KROMA itself could not identify. */
export const UNNAMED_CODEC = 'unknown';

const codecOf = (item: MediaItem): string => item.video?.codec ?? UNNAMED_CODEC;

/**
 * How a picture reads to a viewer: the tier the catalogue already names it by.
 * Its LARGER axis decides, because a 3840x1604 scope frame is 4K at 1604 rows.
 */
export function frameLabel({ width, height }: FrameSize): string {
  const tier = TIERS.find(([, at]) => width >= at.width || height >= at.height);
  return tier?.[0] ?? SMALLEST;
}

/**
 * How a decoder's ceiling reads: the largest picture that fits INSIDE it, which
 * is not the same question. A decoder declaring 1920x1920 is a 1080p decoder,
 * not a 1440p one - nothing 1440p wide fits in 1920 columns.
 */
export function ceilingLabel({ width, height }: FrameSize): string {
  const tier = TIERS.find(([, at]) => at.width <= width && at.height <= height);
  return tier?.[0] ?? SMALLEST;
}

/**
 * The largest picture a master may deliver to this device, or undefined where it
 * declared no ceiling. What a client sends the server as `maxFrame`: a bigger
 * source is fitted inside the nearest rung under it, which is the one thing no
 * player does for itself.
 *
 * A master arrives as a copy of `item`'s own codec or as the H.264 re-encode, so
 * the ceiling that holds for both is the SMALLER of the two decoders. Taking the
 * largest across every codec is what lets a device whose H.264 decoder stops
 * below its HEVC one be handed a copy it has just refused.
 */
export function decoderMaxFrame(
  item?: MediaItem,
  caps: PlaybackCapabilities = capabilities(),
): FrameSize | undefined {
  const limits = caps.frameLimits;
  if (!limits) {
    return undefined;
  }
  const h264 = limits[H264];
  const own = (item && limits[codecOf(item)]) ?? h264;
  return h264 && own ? smaller(h264, own) : own;
}

const smaller = (a: FrameSize, b: FrameSize): FrameSize => ({
  width: Math.min(a.width, b.width),
  height: Math.min(a.height, b.height),
});

/**
 * How an overrun reads to a viewer: the tier the picture is in, and the tier the
 * decoder stops at. The two tables answer different questions, so they can land
 * on the same name for a frame that genuinely does not fit: a 2048x858 scope
 * print is 1080p, and so is the 1920x1920 decoder it overruns on width. The
 * frame gives its own size there, because a sentence naming one tier twice tells
 * the viewer nothing.
 */
export function overrunLabels({ frame, limit }: FrameOverrun): {
  source: string;
  ceiling: string;
} {
  const ceiling = ceilingLabel(limit);
  const source = frameLabel(frame);
  return { source: source === ceiling ? `${frame.width}x${frame.height}` : source, ceiling };
}

function undecodable(messageKey: MessageKey): DirectPlayVerdict {
  return { canDirectPlay: false, messageKey, hintKey: 'player.codecUnsupportedHint' };
}

// The one a play request serves when it names none.
function representativeFile(item: MediaItem): MediaFile | undefined {
  const files = item.files ?? [];
  return files.find((f) => f.id === item.defaultFileId) ?? files[0];
}

// A probe ran and could not name the stream. A file never probed is still worth trying.
function nameless(item: MediaItem): boolean {
  const probed = representativeFile(item)?.probed ?? item.video != null;
  return probed && codecOf(item) === UNNAMED_CODEC;
}

// Without a Dolby Vision decoder, 5 and 7 are drawn in the wrong colours, where 8 and 9 only lose
// the dynamic data.
const DV_WITHOUT_A_BASE_LAYER: ReadonlySet<number> = new Set([5, 7]);

/**
 * Whether this device can draw the stream's exact HDR variant, which is not the
 * same question as whether it can decode the codec. Only Dolby Vision without a
 * compatible base layer answers false: every other variant has one, so a device
 * that cannot read the dynamic metadata still draws the picture.
 */
export function canRenderHdr(
  item: MediaItem,
  caps: PlaybackCapabilities = capabilities(),
): boolean {
  const video = item.video;
  if (video?.hdrFormat !== 'dolbyVision' || caps.hdr.dolbyVision) {
    return true;
  }
  const profile = video.dolbyVisionProfile;
  return profile == null || !DV_WITHOUT_A_BASE_LAYER.has(profile);
}

interface DecoderRule {
  codec: 'hevc' | 'h264' | 'av1' | 'vp9';
  plays: MessageKey;
  unsupported: MessageKey;
  /** The decoder a picture above 8 bits needs, where that is a second one. */
  deep?: { decoder: 'hevc10bit' | 'h26410bit'; unsupported: MessageKey };
}

const DECODERS: readonly DecoderRule[] = [
  {
    codec: 'hevc',
    plays: 'player.directPlayHevc',
    unsupported: 'player.hevcUnsupported',
    deep: { decoder: 'hevc10bit', unsupported: 'player.hevc10Unsupported' },
  },
  {
    codec: 'h264',
    plays: 'player.directPlayH264',
    unsupported: 'player.h264Unsupported',
    deep: { decoder: 'h26410bit', unsupported: 'player.h26410Unsupported' },
  },
  { codec: 'av1', plays: 'player.directPlayAv1', unsupported: 'player.av1Unsupported' },
  { codec: 'vp9', plays: 'player.directPlayVp9', unsupported: 'player.vp9Unsupported' },
];

const isDeep = (item: MediaItem): boolean => (item.video?.bitDepth ?? 8) >= 10;

function decoderVerdict(
  item: MediaItem,
  { codec, plays, unsupported, deep }: DecoderRule,
  caps: PlaybackCapabilities,
): DirectPlayVerdict {
  if (!caps[codec]) {
    return undecodable(unsupported);
  }
  if (deep && isDeep(item) && !caps[deep.decoder]) {
    return undecodable(deep.unsupported);
  }
  return { canDirectPlay: true, messageKey: plays };
}

function streamVerdict(item: MediaItem, caps: PlaybackCapabilities): DirectPlayVerdict {
  const rule = DECODERS.find(({ codec }) => codec === codecOf(item));
  if (rule) {
    return decoderVerdict(item, rule, caps);
  }
  return nameless(item)
    ? {
        canDirectPlay: false,
        messageKey: 'player.streamUndescribed',
        hintKey: 'player.streamUndescribedHint',
      }
    : { canDirectPlay: true, messageKey: 'player.directPlayUnknown' };
}

function unreadable(reason: string): DirectPlayVerdict {
  return {
    canDirectPlay: false,
    messageKey: 'player.fileUnreadable',
    messageVars: { reason },
    hintKey: 'player.fileUnreadableHint',
  };
}

function tooLarge(over: FrameOverrun): DirectPlayVerdict {
  return {
    canDirectPlay: false,
    messageKey: 'player.frameTooLarge',
    messageVars: overrunLabels(over),
    hintKey: 'player.frameTooLargeHint',
  };
}

export function canDirectPlay(
  item: MediaItem,
  caps: PlaybackCapabilities = capabilities(),
): DirectPlayVerdict {
  const file = representativeFile(item);
  if (file?.unreadable) {
    return unreadable(file.unreadable);
  }
  const over = beyondDecoder(item, caps);
  if (over) {
    return tooLarge(over);
  }
  return canRenderHdr(item, caps)
    ? streamVerdict(item, caps)
    : undecodable('player.dolbyVisionUnsupported');
}
