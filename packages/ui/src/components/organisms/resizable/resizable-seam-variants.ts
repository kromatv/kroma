import { sv } from '#ui/core';

// Only the seam itself is ever painted, never the grab box around it. Accent
// says ONE thing here - this seam is holding the arrow keys - so a pointer that
// merely passes over it, or leaves it focused, gets the quiet grey.
export const seam = sv({
  slots: {
    root: { flex: true, align: 'center', justify: 'center' },
    seam: { bg: 'transparent', _hover: { bg: 'white/6' }, _focus: { bg: 'white/6' } },
    rule: { bg: 'borderStrong', _hover: { bg: 'textDim' }, _focus: { bg: 'textDim' } },
    grip: { bg: 'textDim', _hover: { bg: 'textMuted' }, _focus: { bg: 'textMuted' } },
  },
  variants: {
    variant: {
      panel: {},
      column: { rule: { bg: 'border' } },
    },
    held: {
      true: {
        seam: { bg: 'accentSoft', _hover: { bg: 'accentSoft' }, _focus: { bg: 'accentSoft' } },
        rule: { bg: 'accent', _hover: { bg: 'accent' }, _focus: { bg: 'accent' } },
        grip: { bg: 'accent', _hover: { bg: 'accent' }, _focus: { bg: 'accent' } },
      },
    },
  },
  defaults: { variant: 'panel', held: false },
});
