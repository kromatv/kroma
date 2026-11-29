import type { IconProps } from '#ui/components/atoms/icon';
import { type StyleDecl, svFor } from '#ui/core';
import { bySize, CONTROL, type ControlMetrics, type ControlSize } from '#ui/lib/field-shell';

const SIZES: readonly ControlSize[] = ['sm', 'md', 'tv'];

const ASIDE_WIDTH: Record<ControlSize, number> = { sm: 256, md: 304, tv: 400 };

const GUTTER: Record<ControlSize, number> = { sm: 8, md: 12, tv: 16 };

const glyphOf = (m: ControlMetrics) => Math.round(m.fontSize * 1.3);

const insetOf = (m: ControlMetrics) => Math.round((m.height - glyphOf(m)) / 2);

const iconsWidth = (size: ControlSize) => CONTROL[size].height + 2 * GUTTER[size];

const sidebarRowVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: {
      row: true,
      align: 'center',
      _hover: { bg: 'tint/6' },
      _press: { bg: 'tint/12' },
      _disabled: { opacity: 0.5 },
    },
    label: { font: 'ui', fontWeight: '500', color: 'textMuted', _hover: { color: 'text' } },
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
    icons: { true: { root: { px: 0, justify: 'center' } } },
    open: { true: { root: { bg: 'tint/6' }, label: { color: 'text' }, icon: { color: 'text' } } },
    current: {
      true: {
        root: { bg: 'accentSoft', _hover: { bg: 'accentSoftHover' } },
        label: { color: 'accentText', _hover: { color: 'accentText' } },
        icon: { color: 'accentText' },
      },
    },
  },
  compound: SIZES.map((size) => ({
    when: { size, icons: true },
    style: { root: { w: CONTROL[size].height, py: 0 } },
  })),
  defaults: { size: 'sm', icons: false, open: false, current: false },
});

type SidebarRowSlots = ReturnType<typeof sidebarRowVariants>;

const sidebarGroupLabelVariants = svFor<{
  root: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: { row: true, align: 'center', _hover: { bg: 'tint/6' }, _press: { bg: 'tint/12' } },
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

export type { SidebarRowSlots };
export { ASIDE_WIDTH, GUTTER, iconsWidth, insetOf, sidebarGroupLabelVariants, sidebarRowVariants };
