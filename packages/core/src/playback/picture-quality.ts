import type { MediaItem } from '@kromatv/client/media';
import type { FrameSize, PlaybackCapabilities } from '../hevc/capabilities';
import { frameLabel } from '../hevc/directplay';

const BOXES = {
  '1080p': { width: 1920, height: 1080 },
  '720p': { width: 1280, height: 720 },
} as const satisfies Record<string, FrameSize>;

type SmallerQuality = keyof typeof BOXES;

/** The picture a viewer asks for: the file's own (`auto`), or one the server
 * makes smaller. */
export type PictureQuality = 'auto' | SmallerQuality;

const SMALLER: readonly SmallerQuality[] = ['1080p', '720p'];

const overflows = (frame: FrameSize, box: FrameSize): boolean =>
  frame.width > box.width || frame.height > box.height;

/** The qualities under the file's own that the server can make of `item`,
 * largest first. */
export function smallerQualities({ video }: Pick<MediaItem, 'video'>): SmallerQuality[] {
  const { width, height } = video ?? {};
  if (!width || !height) {
    return [];
  }
  const frame = { width, height };
  return SMALLER.filter(
    (quality) => overflows(frame, BOXES[quality]) && frameLabel(frame) !== quality,
  );
}

/** The picture `id` stands for on `item`, `auto` where it is none it has. */
export function qualityOf(item: Pick<MediaItem, 'video'>, id: string): PictureQuality {
  return smallerQualities(item).find((quality) => quality === id) ?? 'auto';
}

/** The box the picture of `item` is fitted in for `quality`, or undefined where
 * it keeps its own size. */
export function qualityFrame(
  item: Pick<MediaItem, 'video'>,
  quality: PictureQuality,
): FrameSize | undefined {
  const wanted = qualityOf(item, quality);
  return wanted === 'auto' ? undefined : BOXES[wanted];
}

/** `caps` with no decoder taking a picture of `item` over `quality`, so that
 * whatever plays it asks the server for the smaller one. */
export function capabilitiesUnder(
  caps: PlaybackCapabilities,
  item: Pick<MediaItem, 'video'>,
  quality: PictureQuality,
): PlaybackCapabilities {
  const box = qualityFrame(item, quality);
  if (!box) {
    return caps;
  }
  const codecs = ['h264', ...(item.video?.codec ? [item.video.codec] : [])];
  const boxed = codecs.map((codec) => [codec, under(box, caps.frameLimits?.[codec])]);
  return { ...caps, frameLimits: { ...caps.frameLimits, ...Object.fromEntries(boxed) } };
}

const under = (box: FrameSize, limit: FrameSize = box): FrameSize => ({
  width: Math.min(box.width, limit.width),
  height: Math.min(box.height, limit.height),
});
