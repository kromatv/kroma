import type { SafeInsets } from '../layout/safe-insets';

type SurfaceWidth = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

/**
 * THE overlay ladder: how wide a `<Dialog>` or a `<Drawer>` may be, by the
 * densest thing it holds rather than by a number a call site invented. A panel
 * that picks its own width is how eight of them ended up between 460 and 768
 * with no rule telling them apart, and how a list of rows that each carry a
 * hint came to wrap onto three lines beside half a screen of nothing.
 *
 * | `xs` | a rail: a column of destinations, nothing beside anything |
 * | `sm` | a question and its answer |
 * | `md` | a form: fields stacked, one control per line |
 * | `lg` | rows that each carry a hint, or a form beside a list |
 * | `xl` | a grid, or a browser |
 *
 * Read it where the number itself is needed (a virtualised row measuring
 * itself against the panel); write the STEP everywhere else.
 */
export const SURFACE_WIDTH: Record<SurfaceWidth, number> = {
  xs: 320,
  sm: 440,
  md: 600,
  lg: 760,
  xl: 960,
  '2xl': 1240,
};

/** The gutter a `<Dialog>`'s three bands share on a window wide enough for it. */
export const DIALOG_PAD = 40;

const NARROW = 600;

/** The gutter a `<Dialog>`'s three bands share. 40 frames a panel on a desk;
 *  on a 390pt phone it would leave a 278pt column, so a narrow window keeps
 *  20. */
export function dialogPad(windowWidth: number): number {
  return windowWidth < NARROW ? 20 : DIALOG_PAD;
}

/** The frame a floating surface keeps from the screen's edges. 64 frames a
 *  television; on a phone it would cost a third of the width the panel has to
 *  say anything in, so a narrow window keeps 16. */
export function surfaceGutter(windowWidth: number): number {
  return windowWidth < NARROW ? 16 : 64;
}

/** The padding that holds a floating surface `surfaceGutter` off the screen's
 *  edges, measured from inside the device's own `insets`. */
export function surfaceFrame(
  windowWidth: number,
  insets: SafeInsets,
): { pt: number; pb: number; px: number } {
  const gutter = surfaceGutter(windowWidth);
  return {
    pt: gutter + insets.top,
    pb: gutter + insets.bottom,
    px: gutter + Math.max(insets.left, insets.right),
  };
}

export type { SurfaceWidth };
