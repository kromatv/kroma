import type { IceCandidate, Signal } from '@kromatv/client/together';
import type { Schedule } from '../timing';
import type { CallConnection, CallPathState, CallPicture, CallSending } from './call-media';
import { answered, stayingOpen } from './staying-open';

const UNANSWERED_MS = 10_000;
const BROKEN_MS = 4_000;

const idle = (): void => undefined;

/** What a {@link CallLink} works with and whom it tells: `send` takes its
 * setup messages, `up` runs once it carries, `failed` once it never will, and
 * `face` takes the picture it brings. */
export interface CallLinkOptions {
  connection: CallConnection;
  schedule: Schedule;
  send: (signal: Signal) => void;
  failed: () => void;
  up?: () => void;
  face?: (picture: CallPicture) => void;
}

/** One connection of a room's call: it carries the voice and the face of one
 * talking device to one listening device. The listening side offers and the
 * talking side answers, so two devices never offer to each other at once. A
 * path that comes before the other side's description waits for it. The
 * listening side also gives up on a connection nobody answered or that stays
 * down, so a new one can take its place. One whose talker went quiet can rest
 * for a while, and carries again at once when woken. */
export class CallLink {
  private readonly options: CallLinkOptions;
  private described = false;
  private listening = false;
  private waiting: IceCandidate[] = [];
  private calm: () => void = idle;
  private resting: (() => void) | null = null;
  private standing: CallPathState | null = null;
  private stays = false;
  private brought: CallPicture | null = null;

  constructor(options: CallLinkOptions) {
    this.options = options;
    options.connection.on({
      path: (candidate) => {
        if (candidate) {
          options.send({ type: 'candidate', candidate });
        }
      },
      state: (state) => this.stands(state),
      face: (picture) => {
        this.brought = picture;
        options.face?.(picture);
      },
    });
  }

  /** The face it brings, once it does. */
  get picture(): CallPicture | null {
    return this.brought;
  }

  /** Whether it can rest: it carries, and the other side keeps it too. */
  get lasting(): boolean {
    return this.standing === 'up' && this.stays;
  }

  /** The listening side asks for the talker's voice, and for their face with
   * `face`. */
  async offer(asked: { face: boolean }): Promise<void> {
    this.listening = true;
    this.giveUpAfter(UNANSWERED_MS);
    this.options.send({ type: 'offer', sdp: await this.options.connection.offer(asked) });
  }

  /** The listening side plays the voice it brings, or keeps it silent. */
  voice(heard: { aloud: boolean }): void {
    this.options.connection.voice(heard);
  }

  /** The talking side answers the listener's `sdp` with `sending`. */
  async answer(sdp: string, sending: CallSending): Promise<void> {
    const answer = await this.options.connection.answer(sdp, sending);
    this.options.send({ type: 'answer', sdp: stayingOpen(answer) });
    await this.takeWaiting();
  }

  /** The talking side sends `sending` from now on. */
  async send(sending: CallSending): Promise<void> {
    await this.options.connection.send(sending).catch(idle);
  }

  /** The talking side keeps the face under `bitrate` bits a second. */
  async limit(bitrate: number): Promise<void> {
    await this.options.connection.limit(bitrate).catch(idle);
  }

  /** The listening side takes the talker's answer. */
  async accept(answer: string): Promise<void> {
    const { sdp, stays } = answered(answer);
    this.stays = stays;
    await this.options.connection.accept(sdp);
    await this.takeWaiting();
  }

  /** A network path from the other side. The last, null, needs nothing. */
  async path(candidate: IceCandidate | null): Promise<void> {
    if (!candidate) {
      return;
    }
    if (this.described) {
      await this.options.connection.path(candidate).catch(idle);
    } else {
      this.waiting.push(candidate);
    }
  }

  /** Counts as failed `ms` from now, unless it is woken first. */
  rest(ms: number): void {
    this.resting ??= this.options.schedule(this.options.failed, ms);
  }

  /** Ends a rest, and says whether there was one. */
  wake(): boolean {
    const rested = this.resting;
    this.resting = null;
    rested?.();
    return rested !== null;
  }

  close(): void {
    this.calm();
    this.wake();
    this.options.connection.close();
  }

  private stands(state: CallPathState): void {
    this.calm();
    this.standing = state;
    if (state === 'failed') {
      this.options.failed();
    } else if (state === 'up') {
      this.options.up?.();
    } else if (this.listening) {
      this.giveUpAfter(BROKEN_MS);
    }
  }

  private giveUpAfter(ms: number): void {
    this.calm = this.options.schedule(this.options.failed, ms);
  }

  private async takeWaiting(): Promise<void> {
    this.described = true;
    const waiting = this.waiting;
    this.waiting = [];
    await Promise.all(waiting.map((path) => this.path(path)));
  }
}
