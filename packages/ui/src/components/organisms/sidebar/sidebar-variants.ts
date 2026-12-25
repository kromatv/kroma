import type { IconProps } from '#ui/components/atoms/icon';
import { type StyleDecl, svFor } from '#ui/core';
import { bySize, CONTROL, type ControlMetrics, type ControlSize } from '#ui/lib/field/field-shell';

const SIZES: readonly ControlSize[] = ['sm', 'md', 'tv'];

const ASIDE_WIDTH: Record<ControlSize, number> = { sm: 256, md: 304, tv: 400 };

const RAIL_WIDTH: Record<ControlSize, number> = { sm: 80, md: 96, tv: 128 };

const RAIL_LINES = 2;

const GUTTER: Record<ControlSize, number> = { sm: 8, md: 12, tv: 16 };

const glyphOf = (m: ControlMetrics) => Math.round(m.fontSize * 1.3);

const insetOf = (m: ControlMetrics) => Math.round((m.height - glyphOf(m)) / 2);

const iconsWidth = (size: ControlSize) => CONTROL[size].height + 2 * GUTTER[size];

type SidebarFold = 'none' | 'icons' | 'rail';

const railRow = (m: ControlMetrics) => ({
  root: { py: Math.round(m.py * 0.8), gap: Math.round(m.gap * 0.4), minH: m.height * 1.4 },
  label: { fontSize: Math.round(m.fontSize * 0.8), lineHeight: Math.round(m.line * 0.75) },
  icon: { size: Math.round(m.fontSize * 1.7) },
});

const sidebarRowVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: {
      row: true,
      align: 'center',
      ':hover': { bg: 'tint/6' },
      ':press': { bg: 'tint/12' },
      ':disabled': { opacity: 0.5 },
    },
    label: { font: 'ui', fontWeight: '500', color: 'textMuted', ':hover': { color: 'text' } },
    icon: { color: 'textMuted' },
  },
  variants: {
    size: bySize((m) => ({
      root: {
        gap: Math.round(m.gap * 0.8),
        px: insetOf(m),
        py: Math.round(m.py / 3),
        minH: m.height,
        radius: m.radius,
      },
      label: { fontSize: m.fontSize, lineHeight: m.line },
      icon: { size: glyphOf(m) },
    })),
    fold: {
      none: {},
      icons: { root: { px: 0, justify: 'center' } },
      rail: {
        root: { flexDirection: 'column', justify: 'center', px: 2 },
        label: { textAlign: 'center' },
      },
    },
    open: { true: { root: { bg: 'tint/6' }, label: { color: 'text' }, icon: { color: 'text' } } },
    current: {
      true: {
        root: { bg: 'accentSoft', ':hover': { bg: 'accentSoftHover' } },
        label: { color: 'accentText', ':hover': { color: 'accentText' } },
        icon: { color: 'accentText' },
      },
    },
  },
  compound: SIZES.flatMap((size) => [
    { when: { size, fold: 'icons' as const }, style: { root: { w: CONTROL[size].height, py: 0 } } },
    { when: { size, fold: 'rail' as const }, style: railRow(CONTROL[size]) },
  ]),
  defaults: { size: 'sm', fold: 'none', open: false, current: false },
});

type SidebarRowSlots = ReturnType<typeof sidebarRowVariants>;

const sidebarGroupLabelVariants = svFor<{
  root: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: { row: true, align: 'center', ':hover': { bg: 'tint/6' }, ':press': { bg: 'tint/12' } },
    icon: { color: 'textDim' },
  },
  variants: {
    size: bySize((m) => ({
      root: {
        gap: Math.round(m.gap * 0.8),
        px: insetOf(m),
        minH: Math.round(m.height * 0.8),
        radius: m.radius,
      },
      icon: { size: Math.round(m.fontSize) },
    })),
  },
  defaults: { size: 'sm' },
});

export type { SidebarFold, SidebarRowSlots };
export {
  ASIDE_WIDTH,
  GUTTER,
  iconsWidth,
  insetOf,
  RAIL_LINES,
  RAIL_WIDTH,
  sidebarGroupLabelVariants,
  sidebarRowVariants,
};
