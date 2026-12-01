// The colour of the light around a picture, the way lights behind a television
// take it: headless, so a player's glow and a module driving real bulbs share it.

export type { LinearRgb } from './color';
export { BLACK, linearOf, luminance, srgbByte } from './color';
export type { AmbientIntensity } from './ease';
export { AMBIENT_INTENSITIES, easeColors } from './ease';
export type { AmbientFrame, AmbientRect } from './frame';
export { sameRect, WHOLE_FRAME } from './frame';
export { gradeColor } from './grade';
export type { PictureWatch } from './letterbox';
export { findPicture, settlePicture } from './letterbox';
export { sampleZones } from './sample';
export type { AmbientOptions, AmbientState } from './step';
export { ambientPicture, ambientStep } from './step';
export type { AmbientEdge, AmbientZone, EdgeLayout } from './zones';
export { edgeZones } from './zones';
