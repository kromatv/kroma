import type { LinearRgb } from './color';
import { isCut } from './cut';
import { type AmbientIntensity, easeColors } from './ease';
import { type AmbientFrame, type AmbientRect, WHOLE_FRAME } from './frame';
import { gradeColor } from './grade';
import { findPicture, type PictureWatch, settlePicture } from './letterbox';
import { sampleZones } from './sample';
import type { AmbientZone } from './zones';

/** What the colour of the lights carries from one frame to the next: the zones'
 *  colours as last read (`seen`) and as the lights show them (`colors`). */
export interface AmbientState {
  at: number;
  watch: PictureWatch;
  seen: LinearRgb[];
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

function follow(
  state: AmbientState | null,
  seen: LinearRgb[],
  step: Readonly<{ at: number; intensity: AmbientIntensity }>,
): LinearRgb[] {
  if (!state || isCut(state.seen, seen)) {
    return seen;
  }
  return easeColors(state.colors, seen, {
    elapsedMs: step.at - state.at,
    intensity: step.intensity,
  });
}

/**
 * One frame through the whole pipeline: find the picture inside the bars burned
 * into the frame, take each zone's colour, grade it the way a light shows it and
 * ease it from the last, or take it at once on a cut. Pure, so the same frames at
 * the same times give the same colours on a screen and on a bridge of lights.
 */
export function ambientStep(
  state: AmbientState | null,
  input: Readonly<{ frame: AmbientFrame; at: number }>,
  options: AmbientOptions,
): AmbientState {
  const found = findPicture(input.frame);
  const watch = settlePicture(
    state?.watch ?? { picture: WHOLE_FRAME, candidate: null, since: input.at },
    found,
    input.at,
  );
  const seen = sampleZones(input.frame, found ?? watch.picture, options.zones).map(gradeColor);
  const colors = follow(state, seen, { at: input.at, intensity: options.intensity });
  return { at: input.at, watch, seen, colors };
}
