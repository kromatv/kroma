/// <reference path="lib/types/react-native-tv.d.ts" />
/// <reference path="lib/types/react-native-web.d.ts" />
// @kromatv/ui/kit: the universal component library. Services and `Player` ship
// from `@kromatv/ui` instead, so the two entry points share no symbols.
export * from './components/atoms';
export * from './components/common';
export * from './components/molecules';
export * from './components/organisms';
export * from './components/templates';
export type { FormFactor, KitConfig } from './configure';
export { configureKit, KitProvider } from './configure';
export type { BreakpointScopeProps } from './lib/breakpoint-scope.component';
export { BreakpointScope } from './lib/breakpoint-scope.component';
export type { SafeInsets } from './lib/safe-insets';
export { SafeInsetsProvider } from './lib/safe-insets';
export type {
  AnySv,
  BoxStyleProps,
  Breakpoints,
  ColorValue,
  Resolved,
  Responsive,
  RingToken,
  StyleDecl,
  SvState,
  TextLayoutProps,
  Theme,
  ThemeMode,
  ThemeOverrides,
  ThemeTokens,
  Variant,
  VariantProps,
  VariantSource,
} from './core';
export {
  activeTheme,
  applyMode,
  boxStyle,
  color,
  createTheme,
  currentBreakpoint,
  groundShade,
  KROMA,
  KROMA_KIDS,
  KROMA_KIDS_LIGHT,
  kidsTheme,
  KROMA_LIGHT,
  onPaper,
  readMode,
  registered,
  sharedStyle,
  style,
  styles,
  sv,
  svFor,
  ThemeProvider,
  themed,
  themeVersion,
  useBreakpoint,
  useSystemGround,
  useTheme,
  writeMode,
} from './core';
export { createBreakpointRuntime } from './core/breakpoint';
export { useSv } from './core/recipe';
export { useStyleRuntime, useStyleScope } from './core/style-context';
export { createStyleRuntime } from './core/style-runtime';
export type { StyleScope } from './core/style-scope';
export { DEFAULT_STYLE_SCOPE } from './core/style-scope';
export { resolveStyles, useStyles } from './core/styles';
export { createThemeRuntime } from './core/theme';
export * from './core/tokens';
export { useKidsLook } from './core/use-kids-look.hook';
export { useThemeControls, useThemeVersion } from './core/use-theme.hook';
export type { AnchorPlacement, AnchorRect, AnchorViewport } from './lib/anchor';
export { placeUnder } from './lib/anchor';
export type { ListKeysAt, PanelKeyEvent, PanelScroll } from './lib/anchored-keys.hook';
export { useListKeys, useRowInView } from './lib/anchored-keys.hook';
export {
  PANEL_BACKDROP,
  PANEL_SHELL,
  useAnchoredPlacement,
  useTriggerFocus,
} from './lib/anchored-panel';
export { classes } from './lib/classed';
export { commandKeyLabel, useCommandKey } from './lib/command-key';
export type { TextMatch, TextMatchOptions, TextRun } from './lib/text-match';
export { matchText, textRuns } from './lib/text-match';
export type { Rect } from './lib/cover-rect';
export { coverRect, parsePosition } from './lib/cover-rect';
export { backdropBlur, bgPosition, bgSize, gradient, promote } from './lib/css';
export { ScrollMask } from './lib/scroll-mask.component';
export { TopFade } from './lib/top-fade.component';
export { TopFadeBand } from './lib/top-fade-band.component';
export { ARROW, HAND } from './lib/cursor';
// The one sanctioned way to ask for the DOM from shared code (null on a TV).
export { webDocument, webWindow } from './lib/dom';
export { armEscapeGuard } from './lib/escape-guard';
export type { HoverEvent } from './lib/use-hover.hook';
export { canHover, useHover } from './lib/use-hover.hook';
export type { ControlMetrics, ControlSize } from './lib/field-shell';
export {
  CONTROL,
  controlMetrics,
  NO_OUTLINE,
  useControlMetrics,
  useEntryDefaults,
} from './lib/field-shell';
export { type LineKeys, useDirection, useLineGradient, useLineKeys } from './lib/direction';
export { useFocusNav } from './lib/focus-nav.hook';
export type { FocusDirection, FocusOwner } from './lib/focus-platform';
export { usePlatformFocus } from './lib/focus-platform';
export { useHardwareKeys } from './lib/focus-remote.hook';
export type { FocusScopeProps, ScreenScopeProps } from './lib/focus-scope.component';
export { FocusColumn, FocusRegion, FocusScope } from './lib/focus-scope.component';
export type { FocusScrollProps } from './lib/focus-scroll.component';
export { FocusLine, FocusRail, FocusScroll, FocusSlot } from './lib/focus-scroll.component';
export { useFocusServices } from './lib/focus-services-context';
export { FrostSource } from './lib/gl-frost/frost-source.component';
export type { FrostSourceProps } from './lib/gl-frost/frost-source-types';
export type { FocusNavHandlers } from './lib/focus-types';
export { useFocusVisible } from './lib/focus-visible.hook';
export type {
  FieldErrors,
  Form,
  FormOptions,
  StandardSchemaV1,
  TextBinding,
  ToggleBinding,
} from './lib/form';
export { msg, useForm } from './lib/form';
export { genreIcon } from './lib/genre-icon';
export type { GlyphExports } from './lib/glyph';
export { DEFAULT_ICON_SIZE, DEFAULT_ICON_THICKNESS, hasGlyph, iconNames } from './lib/glyph';
export type { IconCatalog, IconCatalogIndex, IconEntry } from './lib/icon-catalog';
export { createIconCatalog } from './lib/icon-catalog';
export type { IconCatalogLoader, IconLibrary, IconLibraryOptions } from './lib/icons/library';
export {
  createIconLibrary,
  IconLibraryProvider,
  useIconAssets,
  useIconLibrary,
} from './lib/icons/library';
export type { ImageBackend, ImageBackendProps } from './lib/image-backend.hook';
export { reactNativeImage, useImageBackend } from './lib/image-backend.hook';
export { htmlVideoEngines } from './lib/html-video';
export { createInputGate, InputGateProvider, useInputGate } from './lib/input-gate';
export { PageMain } from './lib/landmark.component';
export type { LoopKind } from './lib/loop.hook';
export { useLoop } from './lib/loop.hook';
export { monoFont } from './lib/mono-font';
export type { NativeDevice } from './lib/native-device';
export { nativeDevice } from './lib/native-device';
export type { SessionFlag } from './lib/session-flag';
export { sessionFlag } from './lib/session-flag';
export { OverlayHost } from './lib/overlay-host.component';
export type { PerfReport } from './lib/perf';
export { createPerfSampler } from './lib/perf';
export { PerfProvider, usePerfSampler } from './lib/perf-provider.component';
export { Portal, PortalHost } from './lib/portal.component';
export { createPressGuard, PRESS_GUARD_MS } from './lib/press-guard';
export { useReducedMotion } from './lib/reduced-motion.hook';
export type { ReportCategoryMeta } from './lib/report-categories';
export { REPORT_CATEGORIES } from './lib/report-categories';
export { useRequiredContext } from './lib/required-context.hook';
export type { RingGeometry, RingProps } from './lib/ring';
export { RING_ROTATION, ringGeometry } from './lib/ring';
export { ringRoomBlock, ringRoomInline } from './lib/ring-room';
export type { RingPlacement } from './lib/ring-scope';
export { MEMBER_INSET } from './lib/ring-scope';
export { RingScope } from './lib/ring-scope.component';
export { useShake } from './lib/shake.hook';
export { useShownWhileCurrent } from './lib/shown-while-current.hook';
export type { SlotProps } from './lib/slot.component';
export { Slot } from './lib/slot.component';
export { SORT_ICON } from './lib/sort-icon';
export { useStableCallback } from './lib/stable-callback.hook';
export type { SurfacePresentation } from './lib/surface-presentation.hook';
export type { SurfaceWidth } from './lib/surface-shell';
export { DIALOG_PAD, SURFACE_WIDTH } from './lib/surface-shell';
export { SvgXml } from './lib/svg.component';
export type { CopyState } from './lib/use-copy.hook';
export { useCopy } from './lib/use-copy.hook';
export type { GrowingCount } from './lib/use-growing-count.hook';
export { useGrowingCount } from './lib/use-growing-count.hook';
export { useSettledValue } from './lib/use-settled-value.hook';
export type { WheelSpin } from './lib/wheel-paths';
export {
  KROMA_WHEEL_COLORS,
  KROMA_WHEEL_SEGMENTS,
  WHEEL_SPIN_MS,
  WHEEL_VIEWBOX,
} from './lib/wheel-paths';
export type { KitI18n } from './services/i18n-instance';
