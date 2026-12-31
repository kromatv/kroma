import { chromium, devices, firefox, webkit } from 'playwright';
import { type Packages, unpackTizen, unpackWebos } from '../packages/packages';
import { phoneViewer } from '../viewers/phone-viewer';
import { tvViewer } from '../viewers/tv-viewer';
import type { House, Viewer } from '../viewers/viewer';
import { webViewer } from '../viewers/web-viewer';
import { androidPhone } from './android-phone';
import { androidTv } from './android-tv';
import { linuxApp } from './linux-app';
import { simulatedTv } from './simulated-tv';
import { type Seat, webApp } from './web-app';

const COMPUTER = { viewport: { width: 1440, height: 900 } };

function web(seat: Seat): (packages: Packages, house: House) => Viewer {
  return (_, house) => webViewer(webApp(seat, house.server.url), house);
}

/** Every app the trials know how to open, by the name the command takes. */
export const LINEUP: ReadonlyMap<string, (packages: Packages, house: House) => Viewer> = new Map([
  ['samsung', (packages, house) => tvViewer(simulatedTv('tizen', unpackTizen(packages), 'trial-samsung'), house)],
  ['lg', (packages, house) => tvViewer(simulatedTv('webos', unpackWebos(packages), 'trial-lg'), house)],
  ['linux', (packages, house) => tvViewer(linuxApp(packages.file('kroma-desktop-linux', '.AppImage')), house)],
  [
    'android-tv',
    (packages, house) =>
      tvViewer(androidTv(packages.file('kroma-androidtv-apk', '.apk'), house.server.port), house),
  ],
  [
    'android',
    (packages, house) => {
      const driver = {
        server: packages.file('android-driver', 'server.apk'),
        runner: packages.file('android-driver', 'runner.apk'),
      };
      const apk = packages.file('kroma-mobile-apk', '.apk');
      return phoneViewer(androidPhone(apk, house.server.port, driver), house);
    },
  ],
  ['chrome', web({ name: 'Web, Chrome', browser: chromium, window: COMPUTER })],
  ['safari', web({ name: 'Web, Safari', browser: webkit, window: COMPUTER })],
  ['firefox', web({ name: 'Web, Firefox', browser: firefox, window: COMPUTER })],
  ['chrome-phone', web({ name: 'Web, on a phone', browser: chromium, window: devices['Pixel 7'] })],
]);
