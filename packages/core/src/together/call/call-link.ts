import type { IceCandidate, Signal } from '@kromatv/client/together';
import type { Schedule } from '../timing';
import type { CallConnection, CallPathState, CallPicture, CallSending } from './call-media';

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
 * down, so a new one can take its place. */
export class CallLink {
  private readonly options: CallLinkOptions;
  private described = false;
  private listening = false;
  private waiting: IceCandidate[] = [];
  private calm: () => void = idle;

  constructor(options: CallLinkOptions) {
    this.options = options;
    options.connection.on({
      path: (candidate) => options.send({ type: 'candidate', candidate }),
      state: (state) => this.stands(state),
      face: (picture) => options.face?.(picture),
    });
  }

  /** The listening side asks for the talker's voice and face. */
  async offer(): Promise<void> {
    this.listening = true;
    this.giveUpAfter(UNANSWERED_MS);
    this.options.send({ type: 'offer', sdp: await this.options.connection.offer() });
  }

  /** The talking side answers the listener's `sdp` with `sending`. */
  async answer(sdp: string, sending: CallSending): Promise<void> {
    const answer = await this.options.connection.answer(sdp, sending);
    await this.takeWaiting();
    this.options.send({ type: 'answer', sdp: answer });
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
  async accept(sdp: string): Promise<void> {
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

  close(): void {
    this.calm();
    this.options.connection.close();
  }

  private stands(state: CallPathState): void {
    this.calm();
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
