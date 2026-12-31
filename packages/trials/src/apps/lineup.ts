import { chromium, devices, firefox, webkit } from 'playwright';
import { type Packages, unpackApple, unpackTizen, unpackWebos } from '../packages/packages';
import { phoneViewer } from '../viewers/phone-viewer';
import { tvViewer } from '../viewers/tv-viewer';
import type { House, Viewer } from '../viewers/viewer';
import { webViewer } from '../viewers/web-viewer';
import type { Versions } from './app';
import { androidPhone } from './android-phone';
import { androidTv } from './android-tv';
import { appleTv } from './apple-tv';
import { applePhone, HANDHELDS } from './iphone';
import { linuxApp } from './linux-app';
import { macApp } from './mac-app';
import { simulatedTv } from './simulated-tv';
import { type Seat, webApp } from './web-app';
import { windowsApp } from './windows-app';

const COMPUTER = { viewport: { width: 1440, height: 900 } };

function web(seat: Seat): (packages: Packages, house: House) => Viewer {
  return (_, house) => webViewer(webApp(seat, house.server), house);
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

const IOS_DRIVER = 'driver-ios.tgz';

function apple(kind: keyof typeof HANDHELDS): (packages: Packages, house: House) => Viewer {
  return (packages, house) => {
    const driver = packages.file('simulator-driver', IOS_DRIVER);
    return phoneViewer(
      applePhone({ app: unpackApple(packages, 'simulator-iphone'), driver }, kind),
      house,
    );
  };
}

/** Every app the trials know how to open, by the name the command takes. */
export const LINEUP: ReadonlyMap<string, (packages: Packages, house: House) => Viewer> = new Map([
  [
    'samsung',
    (packages, house) => tvViewer(simulatedTv('tizen', tizen(packages), 'trial-samsung'), house),
  ],
  ['lg', (packages, house) => tvViewer(simulatedTv('webos', webos(packages), 'trial-lg'), house)],
  [
    'linux',
    (packages, house) =>
      tvViewer(linuxApp(versions(packages, 'kroma-desktop-linux', '.AppImage')), house),
  ],
  [
    'windows',
    (packages, house) =>
      tvViewer(windowsApp(versions(packages, 'kroma-desktop-windows', '-setup.exe')), house),
  ],
  [
    'mac',
    (packages, house) => tvViewer(macApp(versions(packages, 'kroma-desktop-macos', '.dmg')), house),
  ],
  [
    'android-tv',
    (packages, house) =>
      tvViewer(
        androidTv(versions(packages, 'kroma-androidtv-apk', '.apk'), house.server.port),
        house,
      ),
  ],
  [
    'android',
    (packages, house) => {
      const driver = {
        server: packages.file('android-driver', 'server.apk'),
        runner: packages.file('android-driver', 'runner.apk'),
      };
      const both = versions(packages, 'kroma-mobile-apk', '.apk');
      return phoneViewer(androidPhone(both, house.server.port, driver), house);
    },
  ],
  ['iphone', apple('iphone')],
  ['ipad', apple('ipad')],
  [
    'apple-tv',
    (packages, house) => {
      const driver = packages.file('simulator-driver', 'driver-tvos.tgz');
      return tvViewer(appleTv({ app: unpackApple(packages, 'simulator-appletv'), driver }), house);
    },
  ],
  ['chrome', web({ name: 'Web, Chrome', browser: chromium, window: COMPUTER })],
  ['safari', web({ name: 'Web, Safari', browser: webkit, window: COMPUTER })],
  ['firefox', web({ name: 'Web, Firefox', browser: firefox, window: COMPUTER })],
  ['chrome-phone', web({ name: 'Web, on a phone', browser: chromium, window: devices['Pixel 7'] })],
]);
