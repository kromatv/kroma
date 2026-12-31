// Android TV's rows are written into its launcher; Apple TV's are parked in the App Group's
// UserDefaults, where targets/top-shelf/ContentProvider.swift reads them.

import { canChangeAppIcon } from '@kromatv/app-icons';
import type { LauncherBackend } from '@kromatv/tv';
import { TvLauncher } from '../../modules/tv-launcher';
import { AppIcons } from './app-icons.component';

function launcherFor(module: NonNullable<typeof TvLauncher>): LauncherBackend {
  return {
    setContinueWatching: (json) => module.setContinueWatching(json),
    setHomeChannel: (json) => module.setHomeChannel(json),
    ...(canChangeAppIcon ? { AppIcons } : {}),
  };
}

export const nativeLauncher: LauncherBackend | null = TvLauncher ? launcherFor(TvLauncher) : null;
