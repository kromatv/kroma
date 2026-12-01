import type { LinearRgb } from './color';
import { type AmbientIntensity, easeColors } from './ease';
import { type AmbientFrame, type AmbientRect, WHOLE_FRAME } from './frame';
import { gradeColor } from './grade';
import { findPicture, type PictureWatch, settlePicture } from './letterbox';
import { sampleZones } from './sample';
import type { AmbientZone } from './zones';

/** What the colour of the lights carries from one frame to the next. */
export interface AmbientState {
  at: number;
  watch: PictureWatch;
  colors: LinearRgb[];
}

/** The zones to colour and how fast their colour follows the picture. */
export interface AmbientOptions {
  zones: readonly AmbientZone[];
  intensity: AmbientIntensity;
}

/** The picture inside the frame, past the bars burned into it, as it is shown. */
export function ambientPicture(state: AmbientState | null): AmbientRect {
  return state?.watch.picture ?? WHOLE_FRAME;
}

/**
 * One frame through the whole pipeline: find the picture inside the bars burned
 * into the frame, take each zone's colour, grade it the way a light shows it and
 * ease it from the last. Pure, so the same frames at the same times give the same
 * colours on a screen and on a bridge of lights.
 */
export function ambientStep(
  state: AmbientState | null,
  input: Readonly<{ frame: AmbientFrame; at: number }>,
  options: AmbientOptions,
): AmbientState {
  const seen = findPicture(input.frame);
  const watch = settlePicture(
    state?.watch ?? { picture: WHOLE_FRAME, candidate: null, since: input.at },
    seen,
    input.at,
  );
  const sampled = sampleZones(input.frame, seen ?? watch.picture, options.zones);
  const colors = easeColors(state?.colors ?? null, sampled.map(gradeColor), {
    elapsedMs: input.at - (state?.at ?? input.at),
    intensity: options.intensity,
  });
  return { at: input.at, watch, colors };
}
