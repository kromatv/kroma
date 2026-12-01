import { openCanvasSampler } from './canvas-sampler.web';
import type { FrameSampler } from './frame-sampler';
import { openGlSampler } from './gl-sampler.web';

function glOrNull(): FrameSampler | null {
  try {
    return openGlSampler();
  } catch {
    return null;
  }
}

/** The cheapest way this browser has to read a video small: WebGL on a GPU, a 2D
 *  canvas otherwise. Null when it has neither. */
export function createFrameSampler(): FrameSampler | null {
  return glOrNull() ?? openCanvasSampler();
}
