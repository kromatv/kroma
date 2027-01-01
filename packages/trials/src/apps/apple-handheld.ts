import { setTimeout } from 'node:timers/promises';
import { AppleApp, type AppleKit } from './apple-app';
import { thingsSeen } from './apple-driver';
import type { AppleDevice } from './apple-simulator';
import { middleOf, type Phone, type Place, type Point, type Thing } from './phone';

/** The iPhone and the iPads the list is tried on, the iPads lying on their side. The large one is
 * about as wide as the window of the app on a Mac. */
export const HANDHELDS = {
  iphone: { name: 'iPhone', device: { system: 'iOS', model: /^iPhone \d+ Pro$/ }, turned: false },
  ipad: { name: 'iPad', device: { system: 'iOS', model: /^iPad Pro 11/ }, turned: true },
  'ipad-13': {
    name: 'iPad, 13 inches',
    device: { system: 'iOS', model: /^iPad Pro 13/ },
    turned: true,
  },
} as const satisfies Record<string, { name: string; device: AppleDevice; turned: boolean }>;

const SCROLLS_TO = { standing: 0.3, lying: 0.55 };
const FOOT = 24;
const QUICK_S = 0.05;
const LETTERS_A_SECOND = 8;
const ASKS_MS = 1500;
const QUESTIONS = [
  { asks: /^Open in “/, answer: 'Open', isAlert: true },
  { asks: /^Save Password\?$/, answer: 'Not Now', isAlert: false },
];
const NO_SCREEN: Place = { x: 0, y: 0, width: 400, height: 800 };

/** The phone app, on a simulated iPhone or iPad. */
export class AppleHandheld extends AppleApp implements Phone {
  readonly name: string;
  readonly computer = 'localhost';
  readonly isSlow = true;
  protected readonly model: AppleDevice;
  private readonly turned: boolean;

  constructor(kit: AppleKit, kind: keyof typeof HANDHELDS) {
    super(kit);
    const { name, device, turned } = HANDHELDS[kind];
    this.name = name;
    this.model = device;
    this.turned = turned;
  }

  override async open(): Promise<void> {
    await super.open();
    if (this.turned) {
      await this.tell('/orientation', { orientation: 'LANDSCAPE' });
    }
  }

  async things(): Promise<Thing[]> {
    const things = await this.look();
    if (!(await this.answered(things))) {
      return things;
    }
    await setTimeout(ASKS_MS);
    return this.look();
  }

  tap(place: Place): Promise<void> {
    return this.tell('/wda/tap', middleOf(place));
  }

  async scroll(): Promise<void> {
    const { width, height } = await this.screen();
    const to = this.turned ? SCROLLS_TO.lying : SCROLLS_TO.standing;
    await this.drag({ x: width / 2, y: height * 0.75 }, { x: width / 2, y: height * to });
  }

  type(text: string): Promise<void> {
    return this.tell('/wda/keys', { value: Array.from(text), frequency: LETTERS_A_SECOND });
  }

  erase(letters: number): Promise<void> {
    return this.type('\b'.repeat(letters));
  }

  enter(): Promise<void> {
    return this.type('\n');
  }

  async follow(link: string): Promise<void> {
    this.held().device.follow(link);
    await setTimeout(ASKS_MS);
    await this.things();
  }

  async back(): Promise<void> {
    const { height } = await this.screen();
    await this.drag({ x: 1, y: height / 2 }, { x: 300, y: height / 2 });
  }

  private async answered(things: readonly Thing[]): Promise<boolean> {
    const question = QUESTIONS.find(({ asks }) => things.some(({ name }) => asks.test(name)));
    const button = things.find(({ name }) => name === question?.answer);
    if (question === undefined || button === undefined) {
      return false;
    }
    await (question.isAlert
      ? this.tell('/alert/accept', { name: question.answer })
      : this.tap(button.place));
    return true;
  }

  private async look(): Promise<Thing[]> {
    const things = thingsSeen(await this.held().driver.ask('/source?format=json'));
    const foot = (things[0]?.place.height ?? 0) - FOOT;
    return this.turned ? things.filter(({ place }) => middleOf(place).y < foot) : things;
  }

  private async tell(path: string, body: object): Promise<void> {
    await this.held().driver.tell(path, body);
  }

  drag(from: Point, to: Point): Promise<void> {
    const way = { fromX: from.x, fromY: from.y, toX: to.x, toY: to.y };
    return this.tell('/wda/dragfromtoforduration', { ...way, duration: QUICK_S });
  }

  private async screen(): Promise<Place> {
    const [screen] = await this.things();
    return screen?.place ?? NO_SCREEN;
  }
}
