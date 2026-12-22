import type { CallRefusal } from './call-media';

/** Where the person's microphone or camera stands in a room's call: `full`
 * when the room has as many cameras as it takes. */
export type DeviceState = 'off' | 'opening' | 'on' | 'full' | CallRefusal;

/** How an {@link OwnDevice} opens, `lost` running if the system takes it back,
 * and whom it tells of each change. */
export interface OwnDeviceOptions<T> {
  open: (lost: () => void) => Promise<T | CallRefusal>;
  onChange: () => void;
}

/** The person's own microphone or camera: off until they turn it on, and what
 * it records while it is. One that opens after they turned it off again is
 * closed at once. */
export class OwnDevice<T extends { stop: () => void }> {
  private readonly options: OwnDeviceOptions<T>;
  private asked: object | null = null;
  private standing: DeviceState = 'off';
  private recording: T | null = null;

  constructor(options: OwnDeviceOptions<T>) {
    this.options = options;
  }

  get state(): DeviceState {
    return this.standing;
  }

  /** What it records, null while it is not on. */
  get recorded(): T | null {
    return this.recording;
  }

  /** Turns it on, unless it is on or opening. */
  async turnOn(): Promise<void> {
    if (this.standing === 'on' || this.standing === 'opening') {
      return;
    }
    const asked = {};
    this.asked = asked;
    this.become('opening');
    const opened = await this.options.open(() => this.lost(asked));
    if (this.asked === asked) {
      this.took(opened);
    } else if (typeof opened !== 'string') {
      opened.stop();
    }
  }

  /** Turns it off at once, saying `why` in its state. */
  turnOff(why: DeviceState = 'off'): void {
    this.asked = null;
    this.recording?.stop();
    this.recording = null;
    this.become(why);
  }

  private took(opened: T | CallRefusal): void {
    if (typeof opened === 'string') {
      this.become(opened);
    } else {
      this.recording = opened;
      this.become('on');
    }
  }

  private lost(asked: object): void {
    if (this.asked === asked) {
      this.turnOff();
    }
  }

  private become(standing: DeviceState): void {
    if (this.standing !== standing) {
      this.standing = standing;
      this.options.onChange();
    }
  }
}
