import { FIELD_OF_VIEW } from './framing';

/** What every stage asks of the canvas it is drawn in. */
export const CANVAS = {
  flat: true,
  camera: { fov: FIELD_OF_VIEW, near: 0.1, far: 60 },
  scene: { environmentIntensity: 0.38 },
  gl: { alpha: true, antialias: true },
};

/** Pixels of the canvas in one of the page, at most. */
export const SHARPEST = 2;

/** Milliseconds that the picture takes to give way to the Kromies. */
export const FADE = 300;

/** Every frame, one frame when something changes, or none at all. */
export type Frameloop = 'always' | 'demand' | 'never';
