import { type Device, THIS_DEVICE } from '#site/lib/device';

const HOPELESS_MS = 66;
const FRAMES = 24;
const FEWEST = 5;
const LONGEST_RUN_MS = 1000;
const LEAST = 0.5;
const STEP = 0.75;
const HELPED = 0.85;

function middleOf(times: readonly number[]): number {
  const quickest = [...times].sort((one, other) => one - other);
  return Math.max(...quickest.slice(0, Math.floor(times.length / 2) + 1));
}

/** How sharply a picture is drawn: less so while the device is too slow for it, and as before if
 *  that does not make it faster. */
export class Pace {
  /** Of the pixels of the screen, from one side to the other. */
  scale: number;
  /** Whether the device cannot follow, however few the pixels. */
  isTooSlow = false;
  readonly #sharpest: number;
  readonly #device: Device;
  #run: number[] = [];
  #spent = 0;
  #first = 0;

  constructor(sharpest: number, device = THIS_DEVICE) {
    this.scale = sharpest;
    this.#sharpest = sharpest;
    this.#device = device;
  }

  /** Takes the milliseconds since the last frame. */
  tick(elapsed: number): void {
    this.#run.push(elapsed);
    this.#spent += elapsed;
    const isLong = this.#run.length >= FEWEST && this.#spent >= LONGEST_RUN_MS;
    if (isLong || this.#run.length === FRAMES) {
      this.#judge(middleOf(this.#run));
      this.#run = [];
      this.#spent = 0;
    }
  }

  #judge(usual: number): void {
    if (usual <= this.#device.usual) {
      return;
    }
    this.#first ||= usual;
    if (this.scale > LEAST * this.#sharpest) {
      this.scale = Math.max(LEAST * this.#sharpest, this.scale * STEP);
      return;
    }
    this.isTooSlow = usual > HOPELESS_MS;
    if (usual > HELPED * this.#first) {
      this.scale = this.#sharpest;
      this.#device.usual = this.isTooSlow ? this.#device.usual : 1.1 * usual;
    }
  }
}
