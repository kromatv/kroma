import { AppInstaller } from '@kromatv/react-native-tv/webos/installer';
import {
  type AppsPlace,
  Installer,
  type InstallerHost,
  type InstallerPictures,
} from '@kromatv/tv/installer';
import { LocaleProvider } from '@kromatv/ui';
import { KIT_FONTS } from '@kromatv/ui/fonts';
import { configureKit, KitProvider } from '@kromatv/ui/kit';
import { useFonts } from 'expo-font';
import busy from '../../assets/installer/busy.webp';
import hello from '../../assets/installer/hello.webp';
import ready from '../../assets/installer/ready.webp';
import roomBusy from '../../assets/installer/room-busy.webp';
import roomHello from '../../assets/installer/room-hello.webp';
import roomReady from '../../assets/installer/room-ready.webp';
import streaks from '../../assets/installer/streaks.webp';

const KIT = configureKit({ ground: 'dark', remote: true, pointerFirst: true });

const PICTURES: InstallerPictures = {
  rooms: { hello: roomHello, busy: roomBusy, ready: roomReady },
  kromies: { hello, busy, ready },
  streaks,
};

const HOST: InstallerHost = {
  canOpenOnce: AppInstaller.canOpenOnce,
  install: () => AppInstaller.install(),
  finish: (end) => AppInstaller.finish(end),
};

/** The whole of the window an installer opens, on a computer that shows its apps in `place`. */
export function InstallerWindow({ place }: Readonly<{ place: AppsPlace }>) {
  const [fontsLoaded, fontError] = useFonts(KIT_FONTS);
  if (!fontsLoaded && !fontError) {
    return null;
  }
  return (
    <KitProvider config={KIT}>
      <LocaleProvider client={null}>
        <Installer host={HOST} pictures={PICTURES} place={place} />
      </LocaleProvider>
    </KitProvider>
  );
}
