import type { UserId } from '@kromatv/client/accounts';
import type { Room } from '@kromatv/client/together';

/** Which of the person's devices are on in the call. */
export interface PartOn {
  mic: boolean;
  camera: boolean;
}

/** How a {@link CallPart} tells the server, and whom it tells when the server
 * kept less than was asked: what it `kept`, and whether that is because the
 * room is `full` of cameras. */
export interface CallPartOptions {
  viewer: UserId | null;
  put: (on: PartOn) => Promise<Room>;
  onRefused: (kept: PartOn, answer: { full: boolean }) => void;
}

const OFF: PartOn = { mic: false, camera: false };
const NEVER = Number.POSITIVE_INFINITY;

const same = (one: PartOn, other: PartOn): boolean =>
  one.mic === other.mic && one.camera === other.camera;

/** This device's part in a room's call as the server holds it. The server is
 * told what is on now, one call at a time, and only when that is news. */
export class CallPart {
  private readonly options: CallPartOptions;
  private asked = OFF;
  private kept = OFF;
  private takenAt = NEVER;
  private telling = Promise.resolve();

  constructor(options: CallPartOptions) {
    this.options = options;
  }

  tell(on: PartOn): void {
    if (!same(on, this.asked)) {
      this.asked = on;
      this.telling = this.telling.then(() => this.put());
    }
  }

  /** Once the server answered everything it was told. */
  settled(): Promise<void> {
    return this.telling;
  }

  /** Whether `room` is as new as the server's last answer, so that a part it
   * names there replaced this one. */
  answeredBy(room: Room): boolean {
    return room.seq >= this.takenAt;
  }

  /** Forgets the part, which another device of the person has now. */
  forget(): void {
    this.asked = OFF;
    this.kept = OFF;
    this.takenAt = NEVER;
  }

  private async put(): Promise<void> {
    const on = this.asked;
    if (same(on, this.kept)) {
      return;
    }
    const room = await this.options.put(on).catch(() => null);
    if (room) {
      this.kept = { mic: on.mic, camera: on.camera && this.showsFace(room) };
      this.takenAt = room.seq;
    }
    if (same(this.asked, on) && !same(this.kept, on)) {
      this.asked = this.kept;
      this.options.onRefused(this.kept, { full: room !== null });
    }
  }

  private showsFace({ members }: Room): boolean {
    return members.some(({ userId, call }) => userId === this.options.viewer && call?.camera);
  }
}
