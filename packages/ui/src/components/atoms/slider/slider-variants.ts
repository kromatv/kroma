import { sv } from '#ui/core';
import { CONTROL } from '#ui/lib/field/field-shell';

export const GEOMETRY = {
  sm: { box: CONTROL.sm.height, thumb: 16, thickness: 6 },
  md: { box: CONTROL.md.height, thumb: 20, thickness: 6 },
  tv: { box: CONTROL.tv.height, thumb: 28, thickness: 8 },
} as const;

const VERTICAL_LENGTH = 160;

export const sliderVariants = sv({
  slots: {
    root: {},
    hit: { fill: true },
    lane: { flex: true },
    track: { radius: 'pill', bg: 'tint/25', overflow: 'hidden' },
    range: { absolute: true, radius: 'pill', bg: 'accent' },
    place: { absolute: true },
  },
  variants: {
    size: {
      sm: {
        root: { minW: GEOMETRY.sm.box, minH: GEOMETRY.sm.box },
        hit: { p: GEOMETRY.sm.thumb / 2 },
        track: { minW: GEOMETRY.sm.thickness, minH: GEOMETRY.sm.thickness },
      },
      md: {
        root: { minW: GEOMETRY.md.box, minH: GEOMETRY.md.box },
        hit: { p: GEOMETRY.md.thumb / 2 },
        track: { minW: GEOMETRY.md.thickness, minH: GEOMETRY.md.thickness },
      },
      tv: {
        root: { minW: GEOMETRY.tv.box, minH: GEOMETRY.tv.box },
        hit: { p: GEOMETRY.tv.thumb / 2 },
        track: { minW: GEOMETRY.tv.thickness, minH: GEOMETRY.tv.thickness },
      },
    },
    orientation: {
      horizontal: {
        lane: { justify: 'center' },
        range: { top: 0, bottom: 0 },
        place: { top: 0, bottom: 0, justify: 'center' },
      },
      vertical: {
        root: { h: VERTICAL_LENGTH },
        lane: { align: 'center' },
        track: { flex: true },
        range: { start: 0, end: 0 },
        place: { start: 0, end: 0, align: 'center' },
      },
    },
    disabled: { true: { root: { opacity: 0.5 } } },
  },
  defaults: { size: 'sm', orientation: 'horizontal', disabled: false },
});

export const thumbVariants = sv({
  base: { radius: 'circle', bg: 'text', border: 'accent' },
  variants: {
    size: {
      sm: { w: GEOMETRY.sm.thumb, h: GEOMETRY.sm.thumb },
      md: { w: GEOMETRY.md.thumb, h: GEOMETRY.md.thumb },
      tv: { w: GEOMETRY.tv.thumb, h: GEOMETRY.tv.thumb },
    },
  },
  defaults: { size: 'sm' },
});
