import type { IconProps } from '#ui/components/atoms/icon';
import { type StyleDecl, svFor } from '#ui/core';
import { bySize, CONTROL, type ControlSize } from '#ui/lib/field/field-shell';

type ListRowSize = ControlSize;

/** What a <ListRow.Root> is drawn on. See its `ground` variant. */
type RowGround = 'artwork' | 'surface';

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
    // The well, the corner, the padding and the height a control of this size
    // wears, so a row and the field beside it are one family (lib/field-shell).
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
    /** What is behind the row. Over `artwork` the translucent well is blurred
     *  and lifted, which is what makes it read as an object on a picture; on a
     *  `surface` - a dialog's card, a settings panel - there is nothing to
     *  stand off, and a blur and a drop shadow on every row of a list that
     *  recycles are paid per frame for nothing. Only the shape changes: the
     *  well, the corner and the outward ring are the same row either way. */
    ground: {
      artwork: {},
      surface: {},
    },
    /** Its own object, or one member of a <ListRow.Group>'s single card. A
     *  member draws no surface: the group carries the well, the blur, the
     *  edge and the lift for the whole list, and hands the member its corner
     *  and its ring. */
    standalone: {
      true: { root: { border: 'border' } },
      false: { root: { bg: 'transparent', ':focus': { bg: 'accentSoft' } } },
    },
    /** Whether the row leads anywhere. The step before the amber edge, and only
     *  a row that does something on press takes it: a settings list is full of
     *  rows that only display. */
    pressable: {
      true: { root: { ':hover': { bg: 'surface3' } } },
    },
    /** The row the list is currently ABOUT: the run being read, the server in
     *  use. A wash, not the focus ring, because a selected row keeps its
     *  reading while the focus is somewhere else entirely. */
    selected: {
      true: { root: { bg: 'accentSoft' }, label: { color: 'accentText' } },
    },
    /** Whether the row opens on a glyph or media. A well's round edge already
     *  stands off the corner, so the row keeps the inset a <TextField> keeps
     *  before its icon instead of a text row's full padding, on both ends so
     *  the chevron answers the well. */
    lead: {
      true: {},
    },
  },
  compound: SIZES.map((size) => ({
    when: { size, lead: true },
    style: { root: { ps: leadInset(size), pe: leadInset(size) } },
  })),
  defaults: {
    size: 'md',
    pressable: false,
    standalone: true,
    ground: 'artwork',
    selected: false,
    lead: false,
  },
});

/** How far a row that leads with a glyph or media keeps its content from its edges. */
function leadInset(size: ListRowSize): number {
  return CONTROL[size].py;
}

export type { ListRowSize, RowGround };
export { leadInset, listRowVariants };
