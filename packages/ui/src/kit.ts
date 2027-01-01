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
export type { BreakpointScopeProps } from './lib/layout/breakpoint-scope.component';
export { BreakpointScope } from './lib/layout/breakpoint-scope.component';
export type { StageFit } from './lib/layout/fit-stage';
export { fitStage } from './lib/layout/fit-stage';
export type { SafeInsets } from './lib/layout/safe-insets';
export { SafeInsetsProvider } from './lib/layout/safe-insets';
export { useWindowZoom, zoomWindow } from './lib/layout/window-zoom';
export type { WindowZoomProps } from './lib/layout/window-zoom.component';
export { WindowZoom } from './lib/layout/window-zoom.component';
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
  useResponsive,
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
export { lineBox } from './core/type-scale';
export { useGround } from './core/use-ground.hook';
export { useKidsLook } from './core/use-kids-look.hook';
export { useThemeControls, useThemeVersion } from './core/use-theme.hook';
export { useTextScale, useTypeScale } from './core/use-type-scale.hook';
export type { AnchorPlacement, AnchorRect, AnchorViewport } from './lib/popup/anchor';
export { placeUnder } from './lib/popup/anchor';
export type { ListKeysAt, PanelKeyEvent, PanelScroll } from './lib/popup/anchored-keys.hook';
export { useListKeys, useRowInView } from './lib/popup/anchored-keys.hook';
export {
  PANEL_BACKDROP,
  PANEL_SHELL,
  useAnchoredPlacement,
  useTriggerFocus,
} from './lib/popup/anchored-panel';
export { classes } from './lib/style/classed';
export { commandKeyLabel, useCommandKey } from './lib/keys/command-key';
export type { TextMatch, TextMatchOptions } from './lib/search/text-match';
export { matchText } from './lib/search/text-match';
export type { TextRun } from './lib/search/text-runs';
export { textRuns } from './lib/search/text-runs';
export type { Rect } from './lib/image/cover-rect';
export { coverRect, parsePosition } from './lib/image/cover-rect';
export { backdropBlur, bgPosition, bgSize, gradient, promote } from './lib/style/css';
export { FrostFade } from './lib/mask/frost-fade.component';
export { OnGround } from './lib/mask/on-ground';
export { ScrollMask } from './lib/mask/scroll-mask.component';
export { TopFade } from './lib/mask/top-fade.component';
export { TopFadeBand } from './lib/mask/top-fade-band.component';
export { ARROW, HAND } from './lib/pointer/cursor';
export { DRAGS_AT_ONCE } from './lib/pointer/drag-start';
export { PressArea } from './lib/pointer/press-area.component';
// The one sanctioned way to ask for the DOM from shared code (null on a TV).
export { webDocument, webWindow } from './lib/dom/dom';
export { armEscapeGuard } from './lib/keys/escape-guard';
export { useDeliberateHover } from './lib/pointer/deliberate-hover.hook';
export type { HoverEvent } from './lib/pointer/use-hover.hook';
export { canHover, useHover } from './lib/pointer/use-hover.hook';
export type { ControlMetrics, ControlSize } from './lib/field/field-shell';
export {
  CONTROL,
  controlMetrics,
  NO_OUTLINE,
  useControlMetrics,
  useEntryDefaults,
} from './lib/field/field-shell';
export {
  type LineKeys,
  useDirection,
  useLineGradient,
  useLineKeys,
} from './lib/language/direction';
export { useFocusNav } from './lib/focus/focus-nav.hook';
export { useFocusArrival } from './lib/focus/focus-arrival.hook';
export type { FocusDirection, FocusOwner } from './lib/focus/focus-platform';
export { usePlatformFocus } from './lib/focus/focus-platform';
export { useHardwareKeys } from './lib/focus/focus-remote.hook';
export type { FocusPlaceProps } from './lib/focus/focus-place.component';
export { FocusPlace } from './lib/focus/focus-place.component';
export type { FocusScopeProps, ScreenScopeProps } from './lib/focus/focus-scope.component';
export { FocusColumn, FocusRegion, FocusScope } from './lib/focus/focus-scope.component';
export type { FocusScreenProps } from './lib/focus/focus-screen.component';
export { FocusScreen } from './lib/focus/focus-screen.component';
export type { ScreenMotion } from './lib/scroll/page-turns';
export type { FocusScrollProps } from './lib/scroll/focus-scroll.component';
export { FocusLine, FocusRail, FocusScroll, FocusSlot } from './lib/scroll/focus-scroll.component';
export type { NodeHandle } from '@kromatv/spatial-nav/react';
export type { FocusWithin } from './lib/focus/focus-within.hook';
export { useFocusWithin } from './lib/focus/focus-within.hook';
export { useFocusedBox } from './lib/focus/focused-box.hook';
export { useFocusServices } from './lib/focus/focus-services-context';
export { FrostSource } from './lib/gl-frost/frost-source.component';
export type { FrostSourceProps } from './lib/gl-frost/frost-source-types';
export type { FocusNavHandlers } from './lib/focus/focus-types';
export { useFocusVisible } from './lib/focus/focus-visible.hook';
export type {
  FieldErrors,
  Form,
  FormOptions,
  StandardSchemaV1,
  TextBinding,
  ToggleBinding,
} from './lib/form';
export { msg, useForm } from './lib/form';
export { genreIcon } from './lib/icons/genre-icon';
export type { GlyphExports } from './lib/icons/glyph';
export { DEFAULT_ICON_SIZE, DEFAULT_ICON_THICKNESS, hasGlyph, iconNames } from './lib/icons/glyph';
export type { IconCatalog, IconCatalogIndex, IconEntry } from './lib/icons/icon-catalog';
export { createIconCatalog } from './lib/icons/icon-catalog';
export type { IconCatalogLoader, IconLibrary, IconLibraryOptions } from './lib/icons/library';
export {
  createIconLibrary,
  IconLibraryProvider,
  useHasGlyph,
  useIconAssets,
  useIconLibrary,
} from './lib/icons/library';
export type { ImageBackend, ImageBackendProps } from './lib/image/image-backend.hook';
export { reactNativeImage, useImageBackend } from './lib/image/image-backend.hook';
export { usePrefetchAhead } from './lib/image/use-prefetch-ahead.hook';
export { usePrefetchAtRest } from './lib/image/use-prefetch-at-rest.hook';
export { filmSurface } from './lib/player/film-surface';
export { htmlVideoEngines } from './lib/player/html-video';
export { useHeldRemote } from './lib/input/held-remote.hook';
export { createInputGate, InputGateProvider, useInputGate } from './lib/input/input-gate';
export { PageMain } from './lib/a11y/landmark.component';
export type { Ease } from './lib/motion/ease';
export { ease } from './lib/motion/ease';
export type { FillViewProps } from './lib/motion/fill-view.component';
export { FillView } from './lib/motion/fill-view.component';
export type { FlightViewProps } from './lib/motion/flight-view.component';
export { FlightView } from './lib/motion/flight-view.component';
export type { FadeThroughProps } from './lib/motion/fade-through.component';
export { FadeThrough } from './lib/motion/fade-through.component';
export type { GlideViewProps } from './lib/motion/glide-view.component';
export { GlideView } from './lib/motion/glide-view.component';
export type { GrowViewProps } from './lib/motion/grow-view.component';
export { boxWithin } from './lib/motion/doors';
export { GrowView } from './lib/motion/grow-view.component';
export { useKeyboardInset } from './lib/layout/keyboard-inset';
export type { LoopKind } from './lib/motion/loop.hook';
export { useLoop } from './lib/motion/loop.hook';
export { monoFont } from './lib/style/mono-font';
export type { NativeDevice } from './lib/device/native-device';
export { nativeDevice } from './lib/device/native-device';
export type { SessionFlag } from './lib/device/session-flag';
export { sessionFlag } from './lib/device/session-flag';
export type { ModalProps } from './lib/overlay/modal.component';
export { Modal } from './lib/overlay/modal.component';
export { closeNewestModal } from './lib/overlay/modal-escape';
export { OverlayHost } from './lib/overlay/overlay-host.component';
export type { PerfReport } from './lib/perf/perf';
export { createPerfSampler } from './lib/perf/perf';
export { PerfProvider, usePerfSampler } from './lib/perf/perf-provider.component';
export { Portal, PortalHost } from './lib/overlay/portal.component';
export { createPressGuard, PRESS_GUARD_MS } from './lib/press/press-guard';
export { measureAnchor } from './lib/popup/anchored-panel';
export { usePainted } from './lib/motion/painted.hook';
export { useReducedMotion } from './lib/motion/reduced-motion.hook';
export type { ReportCategoryMeta } from './lib/player/report-categories';
export { REPORT_CATEGORIES } from './lib/player/report-categories';
export { useRequiredContext } from './lib/parts/required-context.hook';
export type { RingGeometry, RingProps } from './lib/progress/ring';
export { RING_ROTATION, ringGeometry } from './lib/progress/ring';
export { ringRoomBlock, ringRoomInline } from './lib/focus-ring/ring-room';
export type { RingPlacement } from './lib/focus-ring/ring-scope';
export { MEMBER_INSET } from './lib/focus-ring/ring-scope';
export { RingScope } from './lib/focus-ring/ring-scope.component';
export { useShake } from './lib/motion/shake.hook';
export { useShownWhileCurrent } from './lib/scroll/shown-while-current.hook';
export type { SlotProps } from './lib/parts/slot.component';
export { Slot } from './lib/parts/slot.component';
export { SORT_ICON } from './lib/icons/sort-icon';
export { useStableCallback } from './lib/parts/stable-callback.hook';
export type {
  HeldAreaProps,
  HeldGroup,
  HeldLift,
  HeldLine,
  HeldLinesProps,
  HeldMenuBackend,
} from './lib/surface/held-menu';
export type { SlidingSheetProps } from './lib/surface/sliding-sheet';
export type { SurfacePresentation } from './lib/surface/surface-presentation.hook';
export type { SurfaceWidth } from './lib/surface/surface-shell';
export { DIALOG_PAD, SURFACE_WIDTH } from './lib/surface/surface-shell';
export { SvgXml } from './lib/host/svg.component';
export type { CopyState } from './lib/dom/use-copy.hook';
export { useCopy } from './lib/dom/use-copy.hook';
export type { GrowingCount } from './lib/scroll/use-growing-count.hook';
export { type HandTravel, useHandTravel } from './lib/scroll/hand-travel.hook';
export { useRevealRow } from './lib/scroll/use-reveal-row.hook';
export { ScrollEdge } from './lib/scroll/scroll-edge.component';
export type { Strip, StripScrollerProps } from './lib/scroll/strip-scroller-types';
export { StripScroller } from './lib/scroll/strip-scroller.component';
export { useGrowingCount } from './lib/scroll/use-growing-count.hook';
export { useSettledValue } from './lib/motion/use-settled-value.hook';
export { whenIdle } from './lib/when-idle';
export type { WheelSpin } from './lib/brand/wheel-paths';
export {
  KROMA_WHEEL_COLORS,
  KROMA_WHEEL_SEGMENTS,
  WHEEL_SPIN_MS,
  WHEEL_VIEWBOX,
} from './lib/brand/wheel-paths';
export type { KitI18n } from './services/i18n-instance';
