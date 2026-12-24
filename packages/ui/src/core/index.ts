// The styling engine: how a style is written, and how it resolves.
//
//   tokens/        the raw design values; the source of the default theme
//   theme.ts       the live token store: createTheme / setTheme / the version
//   breakpoint-cascade.ts  the mobile-first cascade over the scale, pure
//   breakpoint.ts  the live design width the cascade resolves against
//   atomic/        a style the build compiled: its shape, and how it merges
//   color.ts       what a colour may be written as, and how it resolves
//   shorthands.ts  the vocabulary as a rule table
//   shorthand-resolve.ts  one bag of shorthands -> React Native longhands
//   states.ts      the interaction states, and the masking that keeps them cheap
//   normalize.ts   authored declaration -> the canonical form the resolver merges
//   stabilise.ts   a merged value, registered with the renderer
//   types.ts       the recipe's type surface
//   recipe.ts      `sv`, the compiler
//   styles.ts      `styles`, for the shapes that are not a variant of anything

export type { Breakpoints, Responsive } from './breakpoint';
export { breakpointIndex, createBreakpointRuntime, currentBreakpoint } from './breakpoint';
export type { ColorValue } from './color';
export { color, withAlpha } from './color';
export { normalize } from './normalize';
export { sv, svFor, useSv } from './recipe';
export { boxStyle, declaredBreakpoints, splitShorthand } from './shorthand-resolve';
export type { BoxStyleProps, TextLayoutProps } from './shorthands';
export { TEXT_STYLE_PROPS } from './shorthands';
export { stabilise } from './stabilise';
export type { SvState, SvStateName } from './states';
export { useStyleRuntime, useStyleScope } from './style-context';
export { createStyleRuntime } from './style-runtime';
export type { StyleScope } from './style-scope';
export { DEFAULT_STYLE_SCOPE } from './style-scope';
export { registered, resolveStyles, sharedStyle, style, styles, useStyles } from './styles';
export type { RingToken, Theme, ThemeOverrides, ThemeTokens } from './theme';
export { groundShade, onPaper } from './ground-shade';
export { radiusValue, scaledRadius } from './radius-value';
export {
  activeTheme,
  createTheme,
  createThemeRuntime,
  KROMA,
  KROMA_LIGHT,
  themed,
  themeVersion,
} from './theme';
export { KROMA_KIDS, KROMA_KIDS_LIGHT, kidsTheme } from './theme-kids';
export { useGround } from './use-ground.hook';
export { useKidsLook } from './use-kids-look.hook';
export type { ThemeMode } from './theme-mode';
export { applyMode, readMode, resolveMode, writeMode } from './theme-mode';
export * from './tokens';
export type { AnySv, Resolved, StyleDecl, Variant, VariantProps, VariantSource } from './types';
export { growthCap } from './type-scale';
export { useBreakpoint, useBreakpointStep, useResponsive } from './use-breakpoint.hook';
export { useTextScale, useTypeScale } from './use-type-scale.hook';
export {
  ThemeProvider,
  useSystemGround,
  useTheme,
  useThemeControls,
  useThemeVersion,
} from './use-theme.hook';
