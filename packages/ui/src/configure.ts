import {
  type ComponentType,
  createElement,
  Fragment,
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { FrostBackdropProps } from './components/atoms/frost';
import type { Theme, ThemeMode } from './core';
import { StyleRuntimeProvider, useStyleRuntimeParent } from './core/style-context';
import {
  createStyleRuntime,
  type StyleRuntime,
  type StyleRuntimeOptions,
} from './core/style-runtime';
import { ThemeHost } from './core/theme-host.component';
import { ControlEngineProvider, useProvidedControlEngine } from './lib/control/control-context';
import type { DeviceStore } from './lib/device/device-store';
import type { ControlSize } from './lib/field/field-shell';
import { createFocusServices } from './lib/focus/focus-services';
import { createFrostHost } from './lib/gl-frost/host';
import { FocusServicesProvider, useFocusServicesParent } from './lib/focus/focus-services-context';
import type { ImageBackend } from './lib/image/image-backend.hook';
import { createInputGate, InputGateProvider, useInputGateParent } from './lib/input/input-gate';
import {
  createInputSource,
  InputSourceProvider,
  useInputSourceParent,
} from './lib/input/input-source';
import { InspectAnchor } from './lib/inspect/inspect-anchor';
import { KitSettingsContext, useKitSettings } from './lib/kit-settings';
import { createMenuKeys } from './lib/keys/menu-keys';
import { createRingLift } from './lib/focus-ring/ring-lift';
import { createScrollLock } from './lib/overlay/scroll-lock';
import type { SurfacePresentation } from './lib/surface/surface-presentation.hook';

/**
 * How far the reader sits and what they type with. Every consequence follows
 * from that one word, so a shell states it once instead of restating each:
 *
 * - `tv` is the kit's own default. A field is a value with a caret, typing
 *   arrives from an on-screen keyboard, and controls are sized for a room.
 * - `phone` has a real keyboard, so a field focuses a real entry and summons
 *   the IME, and an anchored surface opens as a sheet because a handset has no
 *   room beside a trigger for a panel.
 * - `browser` is the same keyboard at arm's length, at console density, with
 *   surfaces left to the platform: a panel under a pointer.
 */
export type FormFactor = 'tv' | 'phone' | 'browser';

type EntryDefaults = Readonly<{ physicalKeyboard: boolean; size: ControlSize }>;

const FORM_FACTOR: Readonly<
  Record<
    FormFactor,
    {
      entry: EntryDefaults;
      surfaces: SurfacePresentation;
      frostLayerOnly?: boolean;
      veilBitmap: boolean;
    }
  >
> = {
  tv: {
    entry: { physicalKeyboard: false, size: 'tv' },
    surfaces: 'auto',
    frostLayerOnly: true,
    veilBitmap: true,
  },
  phone: { entry: { physicalKeyboard: true, size: 'md' }, surfaces: 'dialog', veilBitmap: false },
  browser: { entry: { physicalKeyboard: true, size: 'sm' }, surfaces: 'auto', veilBitmap: false },
};

export interface KitConfig<P extends FrostBackdropProps = FrostBackdropProps> {
  formFactor?: FormFactor;
  /** Lays the tree out at this width instead of the surface's own. A root that
   *  drops it measures the surface again. */
  designWidth?: number;
  remote?: boolean;
  deviceStore?: DeviceStore | null;
  frostEnabled?: boolean;
  /** Frost drawn only by a `<FrostSource>`'s layer: anywhere else a frosted
   *  surface keeps its plain fill. Defaults to true for `tv`, false otherwise. */
  frostLayerOnly?: boolean;
  /** Draw a veil's ramp once into a small bitmap the compositor stretches,
   *  rather than as a CSS gradient the page rasterizes. Defaults to false for
   *  `browser` and `phone`, true otherwise. */
  veilBitmap?: boolean;
  /** Light the focus ring on what the pointer focuses, as a desktop window
   *  driven by a mouse wants. Default false: the ring follows keys only. */
  pointerShowsFocus?: boolean;
  entry?: Partial<EntryDefaults>;
  surfaces?: SurfacePresentation;
  ground?: ThemeMode;
  theme?: Theme;
  image?: ImageBackend;
  frost?: ComponentType<P>;
  /** The platform's glass material, for a surface that floats over the
   *  content rather than sitting in it (a tab bar, a button over artwork).
   *  Absent, those surfaces wear `frost` like every other. */
  glass?: ComponentType<FrostBackdropProps>;
}

/** Prepare immutable root configuration. The mounted provider applies it.
 * Pass the result to KitProvider; capability defaults belong to that tree. */
export function configureKit<P extends FrostBackdropProps = FrostBackdropProps>(
  config: Readonly<KitConfig<P>>,
): Readonly<KitConfig<P>> {
  return Object.freeze({ ...config });
}

type Backdrops = Pick<ReturnType<typeof useKitSettings>, 'frost' | 'glass'>;

function backdropsOf<P extends FrostBackdropProps>(
  config: Readonly<KitConfig<P>>,
  parent: Backdrops,
): Backdrops {
  return {
    frost: (config.frost ?? parent.frost) as ComponentType<FrostBackdropProps> | null,
    glass: config.glass ?? parent.glass,
  };
}

const EMPTY = Object.freeze({});
/** Supplies root defaults; nested providers inherit unspecified capabilities. */
export function KitProvider<P extends FrostBackdropProps = FrostBackdropProps>({
  config = EMPTY,
  children,
}: {
  config?: Readonly<KitConfig<P>>;
  children?: ReactNode;
}): ReactElement {
  const parent = useKitSettings();

  const inheritedInput = useInputSourceParent();
  const [ownedInput] = useState(() =>
    createInputSource({ pointerShowsFocus: config.pointerShowsFocus }),
  );
  const input = inheritedInput ?? ownedInput;
  useEffect(() => input.retain(), [input]);
  const [ringLift] = useState(createRingLift);
  useEffect(() => ringLift.retain(), [ringLift]);
  const inheritedGate = useInputGateParent();
  const [ownedGate] = useState(createInputGate);
  const inheritedFocus = useFocusServicesParent();
  const [ownedFocus] = useState(() =>
    createFocusServices(config.remote ?? false, inheritedGate ?? ownedGate, input),
  );
  const focus = config.remote === undefined ? (inheritedFocus ?? ownedFocus) : ownedFocus;
  const controls = useProvidedControlEngine();
  const [menuKeys] = useState(createMenuKeys);
  const [scrollLock] = useState(createScrollLock);
  const [frostHost] = useState(createFrostHost);
  const value = useMemo(() => {
    const preset = config.formFactor && FORM_FACTOR[config.formFactor];
    return {
      deviceStore: config.deviceStore === undefined ? parent.deviceStore : config.deviceStore,
      menuKeys: parent.menuKeys ?? menuKeys,
      scrollLock: parent.scrollLock ?? scrollLock,
      entry: { ...parent.entry, ...preset?.entry, ...config.entry },
      surfaces: config.surfaces ?? preset?.surfaces ?? parent.surfaces,
      frostEnabled: config.frostEnabled ?? parent.frostEnabled,
      frostLayerOnly: config.frostLayerOnly ?? preset?.frostLayerOnly ?? parent.frostLayerOnly,
      veilBitmap: config.veilBitmap ?? preset?.veilBitmap ?? parent.veilBitmap,
      image: config.image ?? parent.image,
      ...backdropsOf(config, parent),
      frostHost: parent.frostHost ?? frostHost,
    };
  }, [parent, config, scrollLock, menuKeys, frostHost]);
  return createElement(
    Fragment,
    null,
    createElement(InspectAnchor, { focus: focus.holder, controls }),
    createElement(
      FocusServicesProvider,
      { value: focus },
      createElement(
        InputSourceProvider,
        { value: input },
        createElement(
          InputGateProvider,
          { value: inheritedGate ?? ownedGate },
          createElement(
            ControlEngineProvider,
            { value: controls },
            createElement(
              KitSettingsContext.Provider,
              { value },
              createElement(KitStyleProvider, { config }, children),
            ),
          ),
        ),
      ),
    ),
  );
}

/** Ownership changes remount only this explicit styling boundary. */
function KitStyleProvider({
  config,
  children,
}: Readonly<{ config: Readonly<StyleRuntimeOptions>; children?: ReactNode }>): ReactElement {
  const parent = useStyleRuntimeParent();
  const ownsTheme = !parent || config.theme !== undefined || config.ground !== undefined;
  const ownsWidth = !parent || config.designWidth !== undefined;
  if (!ownsTheme && !ownsWidth) {
    return createElement(Fragment, null, children);
  }
  return createElement(
    OwnedKitStyleProvider,
    { key: `${ownsTheme}:${ownsWidth}`, config, parent: parent ?? undefined },
    children,
  );
}
function usePinnedWidth(runtime: StyleRuntime, width: number | undefined): void {
  const placed = useRef(false);
  useEffect(() => {
    if (width !== undefined) {
      runtime.breakpoints.pinDesignWidth(width);
      placed.current = true;
    } else if (placed.current) {
      runtime.breakpoints.pinDesignWidth();
      placed.current = false;
    }
  }, [width, runtime]);
}

function OwnedKitStyleProvider({
  config,
  parent,
  children,
}: Readonly<{
  config: Readonly<StyleRuntimeOptions>;
  parent?: StyleRuntime;
  children?: ReactNode;
}>): ReactElement {
  const [runtime] = useState(() => createStyleRuntime(config, parent));
  useEffect(() => runtime.breakpoints.retain(), [runtime]);
  useEffect(() => {
    if (config.ground && config.ground !== runtime.mode()) {
      runtime.setMode(config.ground);
    }
  }, [config.ground, runtime]);
  useEffect(() => {
    if (config.theme) {
      runtime.theme.setTheme(config.theme);
    }
  }, [config.theme, runtime]);
  usePinnedWidth(runtime, config.designWidth);
  return createElement(
    StyleRuntimeProvider,
    { runtime },
    createElement(ThemeHost, { runtime, themeScope: runtime.theme !== parent?.theme }, children),
  );
}
