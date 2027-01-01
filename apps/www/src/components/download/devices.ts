import {
  IconBrandAndroid,
  IconBrandApple,
  IconBrandDocker,
  IconBrandWindows,
  IconServer,
  IconTerminal2,
  IconWorld,
} from '@tabler/icons-react';
import type { ComponentType } from 'react';
import {
  Browser,
  Linux,
  Macos,
  Windows,
} from '#site/components/download/families/computers.component';
import { Android, AndroidTv } from '#site/components/download/families/android.component';
import { Iphone } from '#site/components/download/families/mobile.component';
import { Docker, Source, Synology } from '#site/components/download/families/server.component';
import {
  AppleTv,
  Lg,
  Samsung,
  SteamDeck,
} from '#site/components/download/families/televisions.component';
import type { IconComponent } from '#site/components/download/icon';
import { LgIcon } from '#site/components/download/lg-icon.component';
import { LinuxIcon } from '#site/components/download/linux-icon.component';
import { SamsungIcon } from '#site/components/download/samsung-icon.component';
import { SteamDeckIcon } from '#site/components/download/steam-deck-icon.component';
import type { DeviceId, FamilyId } from '#site/lib/download-devices';
import type { StageId } from '#site/lib/download-stage/plan';
import { m } from '#site/paraglide/messages';

export interface DeviceFace {
  name: () => string;
  icon: IconComponent;
  /** Whether its icon already says its name. */
  isLogoOnly?: boolean;
  /** What stands on the stage for it. */
  stage: StageId;
  /** How to get KROMA for it. */
  Words: ComponentType;
}

const named = (name: string) => () => name;

/** How the page shows each device. */
export const DEVICE_FACES: Readonly<Record<DeviceId, DeviceFace>> = {
  samsung: {
    name: named('Samsung'),
    icon: SamsungIcon,
    isLogoOnly: true,
    stage: 'television',
    Words: Samsung,
  },
  lg: { name: named('LG'), icon: LgIcon, stage: 'television', Words: Lg },
  'android-tv': {
    name: named('Android TV'),
    icon: IconBrandAndroid,
    stage: 'television',
    Words: AndroidTv,
  },
  'apple-tv': {
    name: named('Apple TV'),
    icon: IconBrandApple,
    stage: 'television',
    Words: AppleTv,
  },
  'steam-deck': {
    name: named('Steam Deck'),
    icon: SteamDeckIcon,
    stage: 'handheld',
    Words: SteamDeck,
  },
  iphone: { name: named('iPhone & iPad'), icon: IconBrandApple, stage: 'slates', Words: Iphone },
  android: { name: named('Android'), icon: IconBrandAndroid, stage: 'phone', Words: Android },
  macos: { name: named('macOS'), icon: IconBrandApple, stage: 'laptop', Words: Macos },
  windows: { name: named('Windows'), icon: IconBrandWindows, stage: 'laptop', Words: Windows },
  linux: { name: named('Linux'), icon: LinuxIcon, stage: 'laptop', Words: Linux },
  browser: { name: m.download_in_browser, icon: IconWorld, stage: 'laptop', Words: Browser },
  docker: { name: named('Docker'), icon: IconBrandDocker, stage: 'server', Words: Docker },
  synology: { name: named('Synology'), icon: IconServer, stage: 'disks', Words: Synology },
  source: {
    name: m.download_server_cargo_title,
    icon: IconTerminal2,
    stage: 'server',
    Words: Source,
  },
};

export const FAMILY_NAMES: Readonly<Record<FamilyId, () => string>> = {
  televisions: m.download_family_tv_title,
  mobile: m.download_family_mobile_title,
  computers: m.download_family_desktop_title,
  server: m.download_family_server_title,
};
