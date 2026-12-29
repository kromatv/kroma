import { color, type Theme } from '@kromatv/ui/kit';

/** A colour of the theme by its token, `bg` or `bg/40`. */
type Shade = (token: string) => string;

/** The gradients of `layers` one over the other, in the colours of the theme it is given. */
export const themeRamp =
  (layers: (shade: Shade) => readonly string[]) =>
  (theme: Theme): string =>
    layers((token) => color(token, theme)).join(', ');
