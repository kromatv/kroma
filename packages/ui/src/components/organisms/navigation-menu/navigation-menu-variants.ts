import type { IconProps } from '#ui/components/atoms/icon';
import { type StyleDecl, svFor } from '#ui/core';
import { bySize } from '#ui/lib/field/field-shell';

const navigationMenuVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: { row: true, align: 'center', ':hover': { bg: 'tint/8' }, ':press': { bg: 'tint/14' } },
    label: { font: 'ui', fontWeight: '500', color: 'text' },
    icon: { color: 'textMuted' },
  },
  variants: {
    size: bySize((m) => ({
      root: { gap: Math.round(m.gap / 2), px: m.px, minH: m.height, radius: m.radius },
      label: { fontSize: m.fontSize, lineHeight: m.line },
      icon: { size: Math.round(m.fontSize * 1.1) },
    })),
    panel: {
      true: { root: { minH: 0, px: 12, py: 9, radius: 'md' } },
    },
    open: {
      true: { root: { bg: 'tint/8' }, icon: { color: 'text' } },
    },
  },
  defaults: { size: 'md', panel: false, open: false },
});

type NavigationMenuSlots = ReturnType<typeof navigationMenuVariants>;

export type { NavigationMenuSlots };
export { navigationMenuVariants };
