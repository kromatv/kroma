import type { DeviceId, KromaClient } from '@kromatv/client';
import type { CastCommandEnvelope, CastWakeHint } from '@kromatv/client/cast';
import { KromaEvents, type ServerEvent } from '@kromatv/client/events';
import type { Translate } from '@kromatv/i18n';
import { applyCastCommand, type CastDeps } from '#tv/features/cast/apply-command';
import { startCastBeat } from '#tv/features/cast/cast-beat';
import type { CastOrders } from '#tv/features/cast/cast-orders';
import { sayJoined } from '#tv/features/cast/joined-toast';
import { watchWakeHint, type WakeHintSource } from '#tv/features/cast/wake-hint';
import { type CastPlaybackReport, isPlaying } from '#tv/shared/cast/cast-report';
import type { CastControllerStore } from '#tv/shared/cast/controllers';

const POSITION_BEAT_MS = 1000;

/** What the television says about itself and acts with, as of its last render. */
export interface CastReceiverNow extends CastDeps {
  client: KromaClient;
  name: string;
  platform: string;
  t: Translate;
}

interface CastLinkOptions {
  client: KromaClient;
  receiverId: DeviceId;
  now: () => CastReceiverNow;
  orders: CastOrders;
  remotes: CastControllerStore;
  wake?: WakeHintSource;
}

/** This television's place on its server's list of receivers, from `open` to
 * `close`. Held over the event socket, and over HTTP while the server does not
 * show it on that list, which an older one never does. */
export class CastLink {
  private readonly options: CastLinkOptions;
  private readonly events: KromaEvents;
  private listed = false;
  private hint: CastWakeHint | undefined;
  private stops: (() => void)[] = [];

  constructor(options: CastLinkOptions) {
    const { client } = options;
    this.options = options;
    this.events = new KromaEvents(client.baseUrl, {
      // Per-client bearer (multi-server), not the shared single-session
      // module web/phone use.
      token: () => client.sessionToken,
      onOpen: () => this.opened(),
      onClose: () => this.dropped(),
      onEvent: (event) => this.heard(event),
    });
  }

  open(): void {
    const unsubscribe = this.options.now().bridge.onCastReportChange(() => this.sayPlayback());
    const drift = setInterval(() => this.sayPosition(), POSITION_BEAT_MS);
    this.events.connect();
    const stopBeat = startCastBeat({
      needed: () => !(this.events.open && this.listed),
      announce: () => this.announce(),
    });
    const stopHint = watchWakeHint(this.options.wake, (hint) => {
      this.hint = hint;
      this.sayHello();
    });
    this.stops = [stopHint, unsubscribe, stopBeat, () => clearInterval(drift)];
  }

  /** Closing the socket is what takes this television off the list; the HTTP
   * delete only matters when it got there through an announce, and only while
   * there is still a bearer to send it with. */
  close(): void {
    const { client, receiverId, remotes } = this.options;
    for (const stop of this.stops) {
      stop();
    }
    remotes.setCastUplink(null);
    this.events.close();
    if (client.hasAuth) {
      client.cast.unregister(receiverId).catch(() => undefined);
    }
  }

  private playback(): CastPlaybackReport | null {
    const { bridge, t } = this.options.now();
    return bridge.castReport(t);
  }

  private introduction() {
    const { name, platform } = this.options.now();
    return { receiverId: this.options.receiverId, name, platform, wake: this.hint };
  }

  private sayHello(): void {
    this.events.send({ type: 'cast.hello', ...this.introduction() });
  }

  private sayPlayback(): void {
    this.events.send({ type: 'cast.state', playback: this.playback() });
  }

  private sayPosition(): void {
    if (isPlaying(this.playback())) {
      this.sayPlayback();
    }
  }

  private async announce(): Promise<void> {
    const { client, orders } = this.options;
    const { commands } = await client.cast.announce({
      ...this.introduction(),
      lastAppliedSeq: orders.last(),
      playback: this.playback() ?? undefined,
    });
    await this.obeyInTurn(commands);
  }

  private async obeyInTurn([first, ...rest]: CastCommandEnvelope[]): Promise<void> {
    if (first) {
      await this.obey(first);
      await this.obeyInTurn(rest);
    }
  }

  private async obey(order: CastCommandEnvelope): Promise<void> {
    const { orders, now } = this.options;
    const obeyed = await orders.take(order, (command) => applyCastCommand(command, now()));
    if (obeyed) {
      this.events.send({ type: 'cast.ack', seq: order.seq });
    }
  }

  // The server forgets this receiver the moment its socket closes.
  private opened(): void {
    this.sayHello();
    this.sayPlayback();
    this.options.remotes.setCastUplink((message) => this.events.send(message));
  }

  // The remotes drove this television through that socket, so the top bar must
  // not keep showing a list nothing can act on.
  private dropped(): void {
    this.listed = false;
    this.options.orders.startOver();
    this.options.remotes.setCastUplink(null);
  }

  private heard(event: ServerEvent): void {
    const { receiverId, remotes, now } = this.options;
    if (event.type === 'cast.receiver' && event.receiver.id === receiverId) {
      this.listed = true;
      for (const who of remotes.setCastControllers(event.receiver.controllers)) {
        sayJoined(who, now());
      }
    } else if (event.type === 'cast.receiver.gone' && event.receiverId === receiverId) {
      this.listed = false;
      remotes.setCastControllers([]);
    } else if (event.type === 'cast.command' && event.receiverId === receiverId) {
      void this.obey(event);
    }
  }
}
