import type { ComponentType } from 'react';
import type { FrostBackdropProps, GlassBackdropProps } from '#ui/components/atoms/frost';
import type { StyleRuntimeOptions } from '#ui/core/style-runtime';
import type { ImageBackend } from './image/image-backend.hook';
import type { CopyText, KitSettings } from './kit-settings';
import type { HeldMenuBackend } from './surface/held-menu';
import type { SlidingSheetProps } from './surface/sliding-sheet';
import type { SurfacePresentation } from './surface/surface-presentation.hook';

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

type EntryDefaults = KitSettings['entry'];

type Preset = Pick<KitSettings, 'entry' | 'surfaces' | 'veilBitmap'> &
  Partial<Pick<KitSettings, 'frostLayerOnly'>>;

const PRESETS: Readonly<Record<FormFactor, Preset>> = {
  tv: {
    entry: { physicalKeyboard: false, size: 'tv' },
    surfaces: 'auto',
    frostLayerOnly: true,
    veilBitmap: true,
  },
  phone: { entry: { physicalKeyboard: true, size: 'md' }, surfaces: 'dialog', veilBitmap: false },
  browser: { entry: { physicalKeyboard: true, size: 'sm' }, surfaces: 'auto', veilBitmap: false },
};

const NO_PRESET: Partial<Preset> = {};

export interface KitConfig<
  P extends FrostBackdropProps = FrostBackdropProps,
> extends StyleRuntimeOptions {
  formFactor?: FormFactor;
  /** Lays the tree out at this width instead of the surface's own. A root that
   *  drops it measures the surface again. */
  designWidth?: number;
  remote?: boolean;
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
  /** Open as if the pointer had just moved: what holds the focus wears no ring
   *  until a key is pressed. Default false. */
  pointerFirst?: boolean;
  entry?: Partial<EntryDefaults>;
  surfaces?: SurfacePresentation;
  image?: ImageBackend;
  frost?: ComponentType<P>;
  /** The platform's glass material, which every frosted surface wears in place
   *  of its fill. Absent, they wear `frost`. */
  glass?: ComponentType<GlassBackdropProps>;
  /** Copies a text and says whether it did. Absent, the page's Clipboard API,
   *  which a page served over plain http does not have. */
  copyText?: CopyText;
  /** The system's own menu for a <Menu.Region> a finger holds, on a device that
   *  has one. Absent or null, the kit draws the menu. */
  heldMenu?: HeldMenuBackend | null;
  /** The app's own sheet for a menu on a phone, which a finger slides away.
   *  Absent or null, the kit draws one. */
  sheet?: ComponentType<SlidingSheetProps> | null;
  /** The touch that answers a held <Menu.Region> whose menu the kit draws. */
  buzz?: () => void;
}

type Stated = Readonly<Omit<KitConfig, 'frost'>>;

type Owned = Readonly<Pick<KitSettings, 'menuKeys' | 'scrollLock' | 'frostHost'>>;

function paintOf(config: Stated, preset: Partial<Preset>, parent: KitSettings) {
  return {
    surfaces: config.surfaces ?? preset.surfaces ?? parent.surfaces,
    frostLayerOnly: config.frostLayerOnly ?? preset.frostLayerOnly ?? parent.frostLayerOnly,
    veilBitmap: config.veilBitmap ?? preset.veilBitmap ?? parent.veilBitmap,
    frostEnabled: config.frostEnabled ?? parent.frostEnabled,
  };
}

function backendsOf(config: Stated, parent: KitSettings) {
  return {
    image: config.image ?? parent.image,
    glass: config.glass ?? parent.glass,
    copyText: config.copyText ?? parent.copyText,
    heldMenu: config.heldMenu ?? parent.heldMenu,
    sheet: config.sheet ?? parent.sheet,
    buzz: config.buzz ?? parent.buzz,
  };
}

/** What a root's tree reads, all but its frost: what `config` states, else its
 *  form factor's preset, else the root around it. That root's services win over
 *  the ones this root `owned`. */
export function settingsOf(
  config: Stated,
  parent: KitSettings,
  owned: Owned,
): Omit<KitSettings, 'frost'> {
  const preset = config.formFactor ? PRESETS[config.formFactor] : NO_PRESET;
  return {
    ...paintOf(config, preset, parent),
    deviceStore: config.deviceStore === undefined ? parent.deviceStore : config.deviceStore,
    menuKeys: parent.menuKeys ?? owned.menuKeys,
    scrollLock: parent.scrollLock ?? owned.scrollLock,
    frostHost: parent.frostHost ?? owned.frostHost,
    entry: { ...parent.entry, ...preset.entry, ...config.entry },
    ...backendsOf(config, parent),
  };
}
