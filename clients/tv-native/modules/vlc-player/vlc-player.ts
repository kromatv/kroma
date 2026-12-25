// JS face of the libVLC plane. Android only, and optional, so a build without the
// native module (every Apple target) yields null rather than throwing.
//
// This player exists for what the platform decoder refuses: Media3 falls back to
// nothing, because its ExperimentalFfmpegVideoRenderer answers FORMAT_UNSUPPORTED
// for every format and returns a null decoder. VLC carries its own.

import type { VlcPlaneProps } from '@kromatv/tv/vlc-plane';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';

const nativeModule = requireOptionalNativeModule<{ releaseAll: () => Promise<void> }>('VlcPlayer');

/** Null where the module is not built in, which is how a caller tests for it. */
export const VlcPlayerView: ComponentType<VlcPlaneProps> | null = nativeModule
  ? requireNativeView<VlcPlaneProps>('VlcPlayer')
  : null;

/** Tear down every live libVLC core now, rather than when React unmounts the
 * view. Safe to call when nothing is playing. */
export function releaseVlcPlayers(): void {
  void nativeModule?.releaseAll();
}
