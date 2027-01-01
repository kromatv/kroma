import { type BrowserContextOptions, chromium, devices, firefox, webkit } from 'playwright';
import { type Packages, unpackApple, unpackTizen, unpackWebos } from '../packages/packages';
import { PhoneViewer } from '../viewers/phone-viewer';
import { TvViewer } from '../viewers/tv-viewer';
import type { House, Viewer } from '../viewers/viewer';
import { WebViewer } from '../viewers/web-viewer';
import { AndroidPhone } from './android-phone';
import { AndroidTv } from './android-tv';
import type { Television, Versions } from './app';
import type { AppleKit } from './apple-app';
import { AppleHandheld, type HANDHELDS } from './apple-handheld';
import { AppleTv } from './apple-tv';
import { LinuxApp } from './linux-app';
import { MacApp } from './mac-app';
import { SimulatedTv } from './simulated-tv';
import { type Seat, WebApp } from './web-app';
import { WindowsApp } from './windows-app';

type Opening = (packages: Packages, house: House) => Viewer;

const COMPUTER = { viewport: { width: 1440, height: 900 } };
const WITHOUT_WORKER: BrowserContextOptions = { ...COMPUTER, serviceWorkers: 'block' };

function web(seat: Seat): Opening {
  return (_, house) => new WebViewer(new WebApp(seat, house.server), house);
}

function tv(app: (packages: Packages, house: House) => Television): Opening {
  return (packages, house) => new TvViewer(app(packages, house), house);
}

function versions(packages: Packages, build: string, ending: string): Versions {
  return { now: packages.file(build, ending), released: packages.released(build) };
}

function unpacked({ now, released }: Versions, unpack: (file: string) => string): Versions {
  return { now: unpack(now), released: released === undefined ? undefined : unpack(released) };
}

function tizen(packages: Packages): Versions {
  return unpacked(versions(packages, 'kroma-tizen-tpk', '.tpk'), unpackTizen);
}

function webos(packages: Packages): Versions {
  return unpacked(versions(packages, 'kroma-webos-native-ipk', '.ipk'), unpackWebos);
}

function apple(packages: Packages, app: string, driver: string): AppleKit {
  return {
    app: unpackApple(packages, app),
    driver: packages.file('simulator-driver', driver),
  };
}

function handheld(kind: keyof typeof HANDHELDS): Opening {
  return (packages, house) => {
    const kit = apple(packages, 'simulator-iphone', 'driver-ios.tgz');
    return new PhoneViewer(new AppleHandheld(kit, kind), house);
  };
}

function android(name?: string): Opening {
  return (packages, house) => {
    const hands = {
      server: packages.file('android-driver', 'server.apk'),
      runner: packages.file('android-driver', 'runner.apk'),
      port: house.server.port,
    };
    const apks = versions(packages, 'kroma-mobile-apk', '.apk');
    return new PhoneViewer(new AndroidPhone(apks, hands, name), house);
  };
}

function androidTv(name?: string): Opening {
  return tv(
    (all, { server }) =>
      new AndroidTv(versions(all, 'kroma-androidtv-apk', '.apk'), server.port, name),
  );
}

/** Every app the trials know how to open, by the name the command takes. */
export const LINEUP: ReadonlyMap<string, Opening> = new Map([
  ['samsung', tv((packages) => new SimulatedTv('tizen', tizen(packages)))],
  ['lg', tv((packages) => new SimulatedTv('webos', webos(packages)))],
  ['linux', tv((all) => new LinuxApp(versions(all, 'kroma-desktop-linux', '.AppImage')))],
  ['windows', tv((all) => new WindowsApp(versions(all, 'kroma-desktop-windows', '-setup.exe')))],
  ['mac', tv((all) => new MacApp(versions(all, 'kroma-desktop-macos', '.dmg')))],
  ['android-tv', androidTv()],
  ['android-tv-7', androidTv('Android TV, Android 7')],
  ['android-tv-7-1', androidTv('Android TV, Android 7.1')],
  ['android-tv-8', androidTv('Android TV, Android 8.0')],
  ['android-tv-8-1', androidTv('Android TV, Android 8.1')],
  ['android-tv-9', androidTv('Android TV, Android 9')],
  ['android', android()],
  ['android-7', android('Phone, Android 7')],
  ['android-11', android('Phone, Android 11')],
  ['android-tablet', android('Android tablet')],
  ['iphone', handheld('iphone')],
  ['ipad', handheld('ipad')],
  ['ipad-13', handheld('ipad-13')],
  ['apple-tv', tv((all) => new AppleTv(apple(all, 'simulator-appletv', 'driver-tvos.tgz')))],
  ['chrome', web({ name: 'Web, Chrome', browser: chromium, window: COMPUTER })],
  ['safari', web({ name: 'Web, Safari', browser: webkit, window: WITHOUT_WORKER })],
  ['firefox', web({ name: 'Web, Firefox', browser: firefox, window: COMPUTER })],
  ['chrome-phone', web({ name: 'Web, on a phone', browser: chromium, window: devices['Pixel 7'] })],
]);
