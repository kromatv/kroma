import { nativeHlsCaps } from '@kromatv/core';
import { nativePlayerOs } from '@kromatv/ui/native-player';
import { type MasterOpening, playerMasterUrl } from '#tv/features/playback/player/master-url';

/** The master the player of the platform opens in a native client. */
export function nativeMasterUrl(opening: MasterOpening): string {
  return playerMasterUrl(opening, nativeHlsCaps(nativePlayerOs(), opening.capabilities));
}
