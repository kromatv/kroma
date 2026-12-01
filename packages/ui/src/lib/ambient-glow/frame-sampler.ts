import type { AmbientFrame } from '@kromatv/core';

export const SAMPLE_WIDTH = 64;
export const SAMPLE_HEIGHT = 72;

/** Reads a playing video back at a few thousand pixels. `read` is null until the
 *  video has a frame, and throws on a video the page may not read. */
export interface FrameSampler {
  read(video: HTMLVideoElement): AmbientFrame | null;
  dispose(): void;
}

export const hasFrame = (video: HTMLVideoElement) => video.readyState >= video.HAVE_CURRENT_DATA;
