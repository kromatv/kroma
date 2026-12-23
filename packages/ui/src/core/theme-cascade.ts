import type { Theme } from '#ui/core/theme-create';
import { CSS_COLORS, CSS_FONTS, CSS_RADIUS, CSS_TYPE } from '#ui/core/tokens/css-palette';

/** The theme as the store holds it on a browser: its own structure, with every
 *  token the cascade publishes read back as a property, so it follows a ground
 *  switch a literal could not. */
export function cascading(theme: Theme): Theme {
  return Object.freeze({
    ...theme,
    colors: { ...theme.colors, ...CSS_COLORS },
    radius: { ...theme.radius, ...CSS_RADIUS },
    fonts: { ...theme.fonts, ...CSS_FONTS },
    type: { ...theme.type, ...CSS_TYPE },
  });
}

// What no custom property can carry: the numbers layout is done with. A type
// spec stays the store's everywhere, a text node's rhythm is measured from it.
const CARRIED_BY_STORE: readonly (keyof Theme)[] = [
  'typeSpec',
  'motion',
  'gutter',
  'space',
  'rhythm',
  'tracking',
];

/** Whether two themes agree on everything the cascade cannot repaint, so that
 *  swapping one for the other needs no render. */
export function sameInStore(a: Theme, b: Theme): boolean {
  return CARRIED_BY_STORE.every((group) => JSON.stringify(a[group]) === JSON.stringify(b[group]));
}
