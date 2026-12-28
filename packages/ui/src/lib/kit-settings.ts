import { type ComponentType, createContext, useContext } from 'react';
import type { FrostBackdropProps, GlassBackdropProps } from '#ui/components/atoms/frost';
import type { DeviceStore } from './device/device-store';
import type { ControlSize } from './field/field-shell';
import type { FrostHost } from './gl-frost/host';
import type { ImageBackend } from './image/image-backend.hook';
import type { createMenuKeys } from './keys/menu-keys';
import type { createScrollLock } from './overlay/scroll-lock';
import type { HeldMenuBackend } from './surface/held-menu';
import type { SlidingSheetProps } from './surface/sliding-sheet';
import type { SurfacePresentation } from './surface/surface-presentation.hook';

export type CopyText = (text: string) => Promise<boolean>;

export interface KitSettings {
  deviceStore: DeviceStore | null | undefined;
  menuKeys: ReturnType<typeof createMenuKeys> | null;
  scrollLock: ReturnType<typeof createScrollLock> | null;
  entry: Readonly<{ physicalKeyboard: boolean; size: ControlSize }>;
  frostEnabled: boolean;
  frostLayerOnly: boolean;
  veilBitmap: boolean;
  surfaces: SurfacePresentation;
  image: ImageBackend | null;
  frost: ComponentType<FrostBackdropProps> | null;
  glass: ComponentType<GlassBackdropProps> | null;
  frostHost: FrostHost | null;
  copyText?: CopyText;
  heldMenu: HeldMenuBackend | null;
  sheet: ComponentType<SlidingSheetProps> | null;
  buzz?: () => void;
}
const DEFAULTS: KitSettings = Object.freeze({
  deviceStore: undefined,
  menuKeys: null,
  scrollLock: null,
  entry: Object.freeze({ physicalKeyboard: false, size: 'md' }),
  surfaces: 'auto',
  frostEnabled: true,
  frostLayerOnly: false,
  veilBitmap: true,
  image: null,
  frost: null,
  glass: null,
  frostHost: null,
  heldMenu: null,
  sheet: null,
});
export const KitSettingsContext = createContext<KitSettings>(DEFAULTS);
export function useKitSettings() {
  return useContext(KitSettingsContext);
}
