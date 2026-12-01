import type { AmbientEdge, AmbientRect } from '@kromatv/core';

/** A rectangle in the stage's own units. */
export interface StageBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** One stretch of the stage the picture leaves empty, lit from the picture's `edge`. */
export interface GlowBand {
  edge: AmbientEdge;
  box: StageBox;
}

/** Where the picture lands on the stage, and the empty stretches around it. */
export interface GlowScene {
  stage: { width: number; height: number };
  picture: StageBox;
  bands: GlowBand[];
}

const MIN_BAND = 12;

function fitted(stage: GlowScene['stage'], aspect: number | undefined): StageBox {
  if (!aspect || aspect <= 0 || stage.height <= 0) {
    return { left: 0, top: 0, width: stage.width, height: stage.height };
  }
  if (aspect > stage.width / stage.height) {
    const height = stage.width / aspect;
    return { left: 0, top: (stage.height - height) / 2, width: stage.width, height };
  }
  const width = stage.height * aspect;
  return { left: (stage.width - width) / 2, top: 0, width, height: stage.height };
}

function inside(frame: StageBox, inner: AmbientRect): StageBox {
  return {
    left: frame.left + inner.x * frame.width,
    top: frame.top + inner.y * frame.height,
    width: inner.w * frame.width,
    height: inner.h * frame.height,
  };
}

function around(stage: GlowScene['stage'], p: StageBox): GlowBand[] {
  const bottom = p.top + p.height;
  const right = p.left + p.width;
  const all: GlowBand[] = [
    { edge: 'top', box: { left: 0, top: 0, width: stage.width, height: p.top } },
    {
      edge: 'bottom',
      box: { left: 0, top: bottom, width: stage.width, height: stage.height - bottom },
    },
    { edge: 'left', box: { left: 0, top: p.top, width: p.left, height: p.height } },
    {
      edge: 'right',
      box: { left: right, top: p.top, width: stage.width - right, height: p.height },
    },
  ];
  return all.filter((band) => Math.min(band.box.width, band.box.height) >= MIN_BAND);
}

/**
 * The stage as the glow sees it: the film fitted into it the way `object-fit:
 * contain` fits it, the picture inside the bars burned into the film, and every
 * stretch around that picture wide enough to light. No bands when the picture
 * fills the stage.
 */
export function glowScene(
  stage: GlowScene['stage'],
  aspect: number | undefined,
  inner: AmbientRect,
): GlowScene {
  const picture = inside(fitted(stage, aspect), inner);
  return { stage, picture, bands: around(stage, picture) };
}
