import type { IceCandidate, Signal } from '@kromatv/client/together';
import type { CallConnection, CallVoice } from './call-media';

/** One connection of a room's call: it carries the voice of one talking
 * device to one listening device. The listening side offers and the talking
 * side answers, so two devices never offer to each other at once. A path that
 * comes before the other side's description waits for it. */
export class CallLink {
  private readonly connection: CallConnection;
  private readonly send: (signal: Signal) => void;
  private described = false;
  private waiting: IceCandidate[] = [];

  constructor(connection: CallConnection, send: (signal: Signal) => void, failed: () => void) {
    this.connection = connection;
    this.send = send;
    connection.on({ path: (candidate) => send({ type: 'candidate', candidate }), failed });
  }

  /** The listening side asks for the talker's voice. */
  async offer(): Promise<void> {
    this.send({ type: 'offer', sdp: await this.connection.offer() });
  }

  /** The talking side answers the listener's `sdp` with `voice`. */
  async answer(sdp: string, voice: CallVoice): Promise<void> {
    const answer = await this.connection.answer(sdp, voice);
    await this.takeWaiting();
    this.send({ type: 'answer', sdp: answer });
  }

  /** The listening side takes the talker's answer. */
  async accept(sdp: string): Promise<void> {
    await this.connection.accept(sdp);
    await this.takeWaiting();
  }

  /** A network path from the other side. The last, null, needs nothing. */
  async path(candidate: IceCandidate | null): Promise<void> {
    if (!candidate) {
      return;
    }
    if (this.described) {
      await this.connection.path(candidate).catch(() => undefined);
    } else {
      this.waiting.push(candidate);
    }
  }

  close(): void {
    this.connection.close();
  }

  private async takeWaiting(): Promise<void> {
    this.described = true;
    const waiting = this.waiting;
    this.waiting = [];
    await Promise.all(waiting.map((path) => this.path(path)));
  }
}
