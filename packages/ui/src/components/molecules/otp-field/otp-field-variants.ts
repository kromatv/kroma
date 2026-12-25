import { sv } from '#ui/core';
import { CONTROL } from '#ui/lib/field/field-shell';

type OtpSize = 'md' | 'tv';

// <Frost> clips itself to a corner it cannot inherit, so each size states its radius here too.

const otpVariants = sv({
  slots: {
    slot: { center: true, bg: CONTROL.md.bg, border: 'borderStrong' },
    char: { color: 'text' },
  },
  variants: {
    size: {
      md: { slot: { w: 52, h: 60, radius: CONTROL.md.radius }, char: { text: 'subheading' } },
      tv: { slot: { w: 72, h: 84, radius: CONTROL.tv.radius }, char: { text: 'h1' } },
    },
    state: {
      empty: {},
      filled: {},
      active: { slot: { borderColor: 'accent', bg: 'accentSoft' } },
    },
    /** Dimmed by colour, never by an `opacity` on the row, which would fade the frost and let the
     * picture through. Before `invalid`, so a lockout keeps its red edge. */
    disabled: {
      true: { slot: { borderColor: 'border' }, char: { color: 'textDim' } },
    },
    invalid: {
      true: { slot: { borderColor: 'danger' } },
    },
  },
  compound: [
    // Red even under the caret, or the field forgets the error the moment it is retried.
    {
      when: { state: 'active', invalid: true },
      style: { slot: { borderColor: 'danger' } },
    },
  ],
  defaults: { size: 'md', state: 'empty', disabled: false, invalid: false },
});

export type { OtpSize };
export { otpVariants };
