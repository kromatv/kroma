import { color, type Theme } from '@kromatv/ui/kit';

/** A colour of the theme by its token, `bg` or `bg/40`. */
type Shade = (token: string) => string;

/** The gradients of `layers` one over the other, in the colours of the theme it is given. */
export const themeRamp =
  (layers: (shade: Shade) => readonly string[]) =>
  (theme: Theme): string =>
    layers((token) => color(token, theme)).join(', ');

/** A shade of the page's ground over a picture, from its foot (0) or from its top (180):
 *  each step is a colour of the theme and how many points from there it is reached. */
export const groundShade = (
  degrees: 0 | 180,
  steps: readonly (readonly [token: string, at: number])[],
) =>
  themeRamp((shade) => {
    const stops = steps.map(([token, at]) => `${shade(token)} ${at}px`);
    return [`linear-gradient(${degrees}deg, ${stops.join(', ')})`];
  });
