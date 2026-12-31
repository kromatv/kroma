import type { RemoteKey, Television } from './app';
import { type AppleDriver, appleDriver } from './apple-driver';
import { type AppleSimulator, appleSimulator } from './apple-simulator';
import type { AppleKit } from './iphone';

const BUTTONS: Record<RemoteKey, string> = {
  Up: 'up',
  Down: 'down',
  Left: 'left',
  Right: 'right',
  Enter: 'select',
  Back: 'menu',
  PlayPause: 'playpause',
};

interface Set {
  readonly device: AppleSimulator;
  readonly driver: AppleDriver;
}

/** The Apple TV app in `kit`, on a simulated Apple TV. */
export function appleTv(kit: AppleKit): Television {
  let set: Set | undefined;
  const plugged = (): Set => {
    if (set === undefined) {
      throw new Error('the Apple TV is not open yet');
    }
    return set;
  };
  return {
    name: 'Apple TV',
    open: async () => {
      const device = appleSimulator({ system: 'tvOS', model: /^Apple TV 4K.*1080p/ });
      device.install(kit.app);
      device.launch();
      set = { device, driver: await appleDriver(kit.driver, device) };
    },
    reopen: async () => {
      plugged().device.close();
      plugged().device.launch();
    },
    press: async (...keys) => {
      for (const key of keys) {
        await plugged().driver.tell('/wda/pressButton', { name: BUTTONS[key] });
      }
    },
    picture: async (file) => plugged().device.picture(file),
    trouble: async () => plugged().device.trouble(),
    close: async () => {
      set?.driver.stop();
      set?.device.forget();
    },
  };
}
