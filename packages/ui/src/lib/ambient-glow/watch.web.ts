import { type AmbientIntensity, type AmbientState, ambientStep } from '@kromatv/core';
import { GLOW_ZONES } from './glow-paint';
import type { FrameSampler } from './frame-sampler';
import { createFrameSampler } from './sampler.web';

/** What a watched video's frames are turned into, and how often. */
export interface GlowWatchOptions {
  intensity: AmbientIntensity;
  everyMs: () => number;
  onState: (state: AmbientState) => void;
}

const NOTHING = () => undefined;
const BUDGET = 0.05;
const COST_FOLLOW = 0.2;

type Paced = (now: number, work: () => void) => void;

function pace(everyMs: () => number): Paced {
  let last = Number.NEGATIVE_INFINITY;
  let cost = 0;
  return (now, work) => {
    if (now - last < Math.max(everyMs(), cost / BUDGET)) {
      return;
    }
    last = now;
    const began = performance.now();
    work();
    cost += (performance.now() - began - cost) * COST_FOLLOW;
  };
}

function openSampler(video: HTMLVideoElement): FrameSampler | null {
  if (typeof video.requestVideoFrameCallback !== 'function') {
    return null;
  }
  return createFrameSampler();
}

function readOrNull(sampler: FrameSampler, video: HTMLVideoElement) {
  try {
    return { frame: sampler.read(video) };
  } catch {
    return null;
  }
}

function watchVideo(video: HTMLVideoElement, options: GlowWatchOptions): () => void {
  const sampler = openSampler(video);
  if (!sampler) {
    return NOTHING;
  }
  let state: AmbientState | null = null;
  let handle = 0;
  const paced = pace(options.everyMs);
  const step = { zones: GLOW_ZONES, intensity: options.intensity };
  const stop = () => {
    video.cancelVideoFrameCallback(handle);
    sampler.dispose();
  };
  const onFrame = (now: number) => {
    handle = video.requestVideoFrameCallback(onFrame);
    paced(now, () => {
      const read = readOrNull(sampler, video);
      if (!read) {
        stop();
      } else if (read.frame) {
        state = ambientStep(state, { frame: read.frame, at: now }, step);
        options.onState(state);
      }
    });
  };
  handle = video.requestVideoFrameCallback(onFrame);
  return stop;
}

/**
 * Follows the `<video>` inside `stage` through the frames it presents, and onto
 * the next element when a new stream replaces it. Nothing runs while the film is
 * paused or the tab is hidden: a frame callback only fires for a frame shown. A
 * device slow to read frames reads fewer, so the light never takes more than a
 * twentieth of the main thread.
 */
export function watchStageVideo(stage: HTMLElement, options: GlowWatchOptions): () => void {
  let video: HTMLVideoElement | null = null;
  let stop: () => void = NOTHING;
  const attach = () => {
    const found = stage.querySelector('video');
    if (found === video) {
      return;
    }
    stop();
    video = found;
    stop = found ? watchVideo(found, options) : NOTHING;
  };
  const observer = new MutationObserver(attach);
  observer.observe(stage, { childList: true, subtree: true });
  attach();
  return () => {
    observer.disconnect();
    stop();
  };
}
