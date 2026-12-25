import { sv } from '#ui/core';

// Only the seam itself is ever painted, never the grab box around it. Accent
// says ONE thing here - this seam is holding the arrow keys - so a pointer that
// merely passes over it, or leaves it focused, gets the quiet grey.
export const seam = sv({
  slots: {
    root: { flex: true, align: 'center', justify: 'center' },
    seam: { bg: 'transparent', ':hover': { bg: 'white/6' }, ':focus': { bg: 'white/6' } },
    rule: { bg: 'borderStrong', ':hover': { bg: 'textDim' }, ':focus': { bg: 'textDim' } },
    grip: { bg: 'textDim', ':hover': { bg: 'textMuted' }, ':focus': { bg: 'textMuted' } },
  },
  variants: {
    variant: {
      panel: {},
      column: { rule: { bg: 'border' } },
    },
    held: {
      true: {
        seam: { bg: 'accentSoft', ':hover': { bg: 'accentSoft' }, ':focus': { bg: 'accentSoft' } },
        rule: { bg: 'accent', ':hover': { bg: 'accent' }, ':focus': { bg: 'accent' } },
        grip: { bg: 'accent', ':hover': { bg: 'accent' }, ':focus': { bg: 'accent' } },
      },
    },
  },
  defaults: { variant: 'panel', held: false },
});
