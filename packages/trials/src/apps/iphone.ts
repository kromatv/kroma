import { type AppleDevice, type AppleSimulator, appleSimulator } from './apple-simulator';
import { type AppleDriver, appleDriver, thingsSeen } from './apple-driver';
import type { Phone } from './phone';

/** The iPhone and the iPad the list is tried on. */
export const HANDHELDS = {
  iphone: { name: 'iPhone', device: { system: 'iOS', model: /^iPhone \d+ Pro$/ }, turned: false },
  ipad: { name: 'iPad', device: { system: 'iOS', model: /^iPad Pro 13/ }, turned: true },
} as const satisfies Record<string, { name: string; device: AppleDevice; turned: boolean }>;

/** What a trial on one of Apple's simulators starts from: the app, and the driver's archive. */
export interface AppleKit {
  readonly app: string;
  readonly driver: string;
}

interface Hand {
  readonly device: AppleSimulator;
  readonly driver: AppleDriver;
}

/** The phone app in `kit`, on a simulated iPhone, or an iPad lying on its side. */
export function applePhone(kit: AppleKit, kind: keyof typeof HANDHELDS): Phone {
  const { name, device: model, turned } = HANDHELDS[kind];
  let hand: Hand | undefined;
  const held = (): Hand => {
    if (hand === undefined) {
      throw new Error(`the ${name} is not open yet`);
    }
    return hand;
  };
  const tell = (path: string, body: object) => held().driver.tell(path, body);
  return {
    name,
    computer: 'localhost',
    open: async () => {
      const device = appleSimulator(model);
      device.install(kit.app);
      device.launch();
      hand = { device, driver: await appleDriver(kit.driver, device) };
      if (turned) {
        await tell('/orientation', { orientation: 'LANDSCAPE' });
      }
    },
    reopen: async () => {
      held().device.close();
      held().device.launch();
    },
    things: async () => thingsSeen(await held().driver.ask('/source?format=json')),
    tap: async ({ x, y, width, height }) => {
      await tell('/wda/tap', { x: x + width / 2, y: y + height / 2 });
    },
    scroll: async () => {
      const [screen] = thingsSeen(await held().driver.ask('/source?format=json'));
      const { width, height } = screen?.place ?? { width: 400, height: 800 };
      const middle = { fromX: width / 2, toX: width / 2 };
      await tell('/wda/dragfromtoforduration', {
        ...middle,
        fromY: height * 0.75,
        toY: height * 0.3,
        duration: 0.05,
      });
    },
    type: async (text) => {
      await tell('/wda/keys', { value: Array.from(text) });
    },
    follow: async (link) => held().device.follow(link),
    back: async () => {
      const [screen] = thingsSeen(await held().driver.ask('/source?format=json'));
      const { height } = screen?.place ?? { height: 800 };
      await tell('/wda/dragfromtoforduration', {
        fromX: 1,
        fromY: height / 2,
        toX: 300,
        toY: height / 2,
        duration: 0.05,
      });
    },
    picture: async (file) => held().device.picture(file),
    trouble: async () => held().device.trouble(),
    close: async () => {
      hand?.driver.stop();
      hand?.device.forget();
    },
  };
}
