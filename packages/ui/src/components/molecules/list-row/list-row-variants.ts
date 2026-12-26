import type { IconProps } from '#ui/components/atoms/icon';
import { type StyleDecl, svFor } from '#ui/core';
import { bySize, CONTROL, type ControlSize } from '#ui/lib/field/field-shell';

type ListRowSize = ControlSize;

/** What a <ListRow.Root> is drawn on. See its `ground` variant. */
type RowGround = 'artwork' | 'surface';

/** What a <ListRow.Root>'s press does. See its `tone` prop. */
type RowTone = 'neutral' | 'danger';

const SIZES: readonly ListRowSize[] = ['sm', 'md', 'tv'];

const listRowVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  hint: StyleDecl;
  chevron: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: { w: '100%', row: true, align: 'center' },
    label: { fontWeight: '600' },
    hint: {},
    chevron: { color: 'textDim' },
  },
  variants: {
    size: bySize((m) => ({
      root: {
        gap: m.gap,
        ps: m.px,
        pe: m.px,
        py: m.py,
        radius: m.radius,
        minH: m.height,
        bg: m.bg,
      },
      label: { fontSize: m.fontSize, lineHeight: m.line },
      hint: { fontSize: Math.round(m.fontSize * 0.9) },
      chevron: { size: Math.round(m.fontSize * 1.2) },
    })),
    /** Blurred and lifted over `artwork` only: on a `surface` there is nothing to stand off, and a
     * list that recycles pays for both on every frame. */
    ground: {
      artwork: {},
      surface: {},
    },
    standalone: {
      true: { root: { border: 'border' } },
      false: { root: { bg: 'transparent', ':focus': { bg: 'accentSoft' } } },
    },
    pressable: {
      true: { root: { ':hover': { bg: 'surface3' } } },
    },
    selected: {
      true: { root: { bg: 'accentSoft' }, label: { color: 'accentText' } },
    },
    lead: {
      true: {},
    },
    tone: {
      neutral: {},
      danger: { label: { color: 'danger' } },
    },
  },
  compound: [
    ...SIZES.map((size) => ({
      when: { size, lead: true },
      style: { root: { ps: leadInset(size), pe: leadInset(size) } },
    })),
    {
      when: { tone: 'danger', pressable: true },
      style: { root: { ':hover': { bg: 'danger/8' } } },
    },
  ],
  defaults: {
    size: 'md',
    pressable: false,
    standalone: true,
    ground: 'artwork',
    selected: false,
    lead: false,
    tone: 'neutral',
  },
});

/** How far a row that leads with a glyph or media keeps its content from its edges. */
function leadInset(size: ListRowSize): number {
  return CONTROL[size].py;
}

export type { ListRowSize, RowGround, RowTone };
export { leadInset, listRowVariants };
