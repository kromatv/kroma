import type { IconProps } from '#ui/components/atoms/icon';
import { type StyleDecl, svFor } from '#ui/core';
import { lineBox } from '#ui/core/type-scale';
import { CONTROL, type ControlSize } from '#ui/lib/field/field-shell';

type ListRowSize = ControlSize;

/** What a <ListRow.Root> is drawn on. See its `ground` variant. */
type RowGround = 'artwork' | 'surface';

/** What a <ListRow.Root>'s press does. See its `tone` prop. */
type RowTone = 'neutral' | 'danger';

const SIZES: readonly ListRowSize[] = ['sm', 'md', 'tv'];

interface RowMetrics {
  /** The least height: a glyph in its well and the shell's `py` around it, so
   *  a row of words alone is as tall as the one with a glyph beside it. */
  height: number;
  label: number;
  hint: number;
}

const ROW: Record<ListRowSize, RowMetrics> = {
  sm: { height: 52, label: 15, hint: 13 },
  md: { height: 58, label: 16, hint: 14 },
  tv: { height: 68, label: 26, hint: 23 },
};

const sizeOf = (size: ListRowSize) => {
  const shell = CONTROL[size];
  const row = ROW[size];
  return {
    root: {
      gap: shell.gap,
      ps: shell.px,
      pe: shell.px,
      py: shell.py,
      radius: shell.radius,
      minH: row.height,
      bg: shell.bg,
    },
    label: { fontSize: row.label, lineHeight: shell.line },
    hint: { fontSize: row.hint },
    chevron: { size: Math.round(shell.fontSize * 1.2) },
  };
};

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
    size: { sm: sizeOf('sm'), md: sizeOf('md'), tv: sizeOf('tv') },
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
    chosen: {
      true: {},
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
      when: { chosen: true, standalone: true },
      style: {
        root: {
          bg: 'accentSoft',
          border: 'accent',
          ':hover': { bg: 'accentSoft' },
          ':focus': { borderColor: 'transparent' },
        },
      },
    },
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
    chosen: false,
    lead: false,
    tone: 'neutral',
  },
});

/** The least height of a row with one line of words at a text `scale`. */
function rowHeight(size: ListRowSize, scale: number): number {
  const { py, line } = CONTROL[size];
  return Math.max(ROW[size].height, py * 2 + lineBox(line, 1, scale));
}

/** How far a row that leads with a glyph or media keeps its content from its edges. */
function leadInset(size: ListRowSize): number {
  return CONTROL[size].py;
}

export type { ListRowSize, RowGround, RowTone };
export { leadInset, listRowVariants, rowHeight };
