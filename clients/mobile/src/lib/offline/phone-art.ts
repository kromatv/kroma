import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'expo-image';
import * as Network from 'expo-network';
import { Dimensions } from 'react-native';
import { privateFolder } from '#mobile/lib/phone-folders';
import { type ArtDisk, ArtVault, KeptArt } from './art-vault';
import { jsonFile } from './json-file';
import { logFile } from './log-file';
import type { ArtPlatform } from './warm-art';

const FOLDER = privateFolder('kroma-art');

const ignore = () => undefined;

const asFileUri = (path: string) => (path.startsWith('file://') ? path : `file://${path}`);

async function copy(from: string, to: string): Promise<number> {
  await FileSystem.makeDirectoryAsync(FOLDER, { intermediates: true }).catch(ignore);
  await FileSystem.copyAsync({ from: asFileUri(from), to });
  const info = await FileSystem.getInfoAsync(to);
  return info.exists ? info.size : 0;
}

/** The vault's reach into the phone: expo-image's disk cache, and a folder of
 *  the app's own, which the system never clears. */
export function phoneArtDisk(): ArtDisk {
  return {
    folder: FOLDER,
    index: logFile(FOLDER, 'index'),
    oldIndex: jsonFile(FOLDER, 'index', KeptArt),
    cachedFile: (url) => Image.getCachePathAsync(url).catch(() => null),
    copy,
    remove: (file) => FileSystem.deleteAsync(file, { idempotent: true }).catch(ignore),
    list: () => FileSystem.readDirectoryAsync(FOLDER).catch((): string[] => []),
  };
}

/** The phone's one vault of pictures, shared by every account. */
export const artVault = new ArtVault(phoneArtDisk());

/** Deletes the pictures the phone holds: the vault's copies and expo-image's
 *  caches, on disk and in memory. Downloads keep their own. */
export async function clearPhoneArt(): Promise<void> {
  await Promise.all([
    artVault.clear(),
    Image.clearDiskCache().catch(ignore),
    Image.clearMemoryCache().catch(ignore),
  ]);
}

const ROOMY = new Set([Network.NetworkStateType.WIFI, Network.NetworkStateType.ETHERNET]);

/** A poster warm-up's reach into the phone: expo-network for Wi-Fi, expo-image
 *  for the prefetch into its disk cache, the window for the grids' width. */
export const phoneArt: ArtPlatform = {
  onWifi: () =>
    Network.getNetworkStateAsync().then(
      (state) => state.type !== undefined && ROOMY.has(state.type),
      () => false,
    ),
  prefetch: (urls) => Image.prefetch(urls, 'disk'),
  pageWidth: () => Dimensions.get('window').width,
};
