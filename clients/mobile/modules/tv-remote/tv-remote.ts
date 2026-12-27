import { type NativeModule, requireOptionalNativeModule } from 'expo';

/** The TV the buttons of the remote's Live Activity drive: one that runs KROMA,
 *  through its server, or a Google Cast device with the title this phone put there. */
export interface TvTarget {
  /** What the TV is called. */
  device: string;
  /** The words that say a film plays there. */
  playingOn: string;
  kroma?: {
    server: string;
    receiver: string;
    token: string;
    accessToken: string;
    headers: Record<string, string>;
  };
  googleCast?: { host: string; item: string };
}

declare class TvRemoteNativeModule extends NativeModule {
  aim(target: string | null): Promise<void>;
}

const native = requireOptionalNativeModule<TvRemoteNativeModule>('TvRemote');

/** Keeps the TV a button pressed with the app closed drives, or forgets it. Does
 *  nothing on a build without the native half. */
export async function aimRemote(target: TvTarget | null): Promise<void> {
  await native?.aim(target && JSON.stringify(target));
}
