import type { DeviceId, KromaClient } from '@kromatv/client';
import type { CastCommand, CastReceiver } from '@kromatv/client/cast';
import type { ItemId } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { resolveMasterStart } from '../../playback/master-fetch';
import type { GoogleCastBridge, GoogleCastMediaStatus } from './bridge';
import type { Casting, GoogleCastFailure } from './casting';
import { type GoogleCastControl, type GoogleCastReload, runGoogleCastCommand } from './commands';
import type { GoogleCastLoadDeps } from './load';
import { type LoadIntent, loadDown } from './loader';
import { fetchItem, openingChoice } from './opening';
import { hasRungBelow, PictureWatch } from './picture-watch';
import { ResumeSaver } from './resume';
import { connectedRowId, deviceOfRow } from './rows';
import { rungBelow } from './rungs';
import { GoogleCastState } from './state';
import { afterReport, hear, isOnItsWay } from './status';

/** What a session is built on. `absolute` turns a URL the client built into
 *  one the TV can fetch (a browser's may be relative to the page); `onFailure`
 *  hears a title the TV gave up on by itself, after every rung was tried;
 *  `onRest` hears a title that pauses, or leaves the TV, once its position is
 *  with the server. */
export interface GoogleCastSessionOptions {
  bridge: GoogleCastBridge;
  client: KromaClient;
  t: Translate;
  absolute?: (url: string) => string;
  masterStart?: (url: string, requestedSec: number) => Promise<number>;
  now?: () => number;
  onFailure?: (failure: GoogleCastFailure) => void;
  onRest?: () => void;
}

type Outcome = Promise<GoogleCastFailure | null>;

const SETTLED_MS = 20_000;
const NOTHING_CAST: Outcome = Promise.resolve('cast.failed');

/**
 * Casting to Google Cast TVs through one platform's bridge: the rows a picker
 * lists, the title this sender put on the TV, the orders a remote sends, and
 * the resume point the TV never reports. The same code on every platform.
 */
export class GoogleCastSession {
  private readonly bridge: GoogleCastBridge;
  private readonly client: KromaClient;
  private readonly now: () => number;
  private readonly onFailure: (failure: GoogleCastFailure) => void;
  private deps: GoogleCastLoadDeps;
  private readonly saver: ResumeSaver;
  private readonly state: GoogleCastState;
  private readonly picture: PictureWatch;
  private readonly rungs = new Map<string, number>();
  private readonly control: GoogleCastControl;
  private unsubscribe: (() => void) | null = null;
  private loads = 0;

  constructor(options: GoogleCastSessionOptions) {
    const { bridge, client, t } = options;
    this.bridge = bridge;
    this.client = client;
    this.now = options.now ?? Date.now;
    this.onFailure = options.onFailure ?? (() => undefined);
    const absolute = options.absolute ?? ((url: string) => url);
    const masterStart = options.masterStart ?? resolveMasterStart;
    this.deps = { client, t, absolute, masterStart };
    this.state = new GoogleCastState(bridge.snapshot(), t, this.now);
    this.saver = new ResumeSaver({
      client,
      now: this.now,
      playhead: () => this.state.playhead,
      onRest: options.onRest ?? (() => undefined),
    });
    this.picture = new PictureWatch(this.now, () => this.onLate());
    this.control = this.controlFor();
  }

  /** The rows to list, the same array until one of them changes. Bound, so
   *  it can be handed on as it is. */
  readonly receivers = (): CastReceiver[] => this.state.receivers();

  /** Listens to the bridge while anything listens here, and saves the resume
   *  point only then. Bound, so it can be handed on as it is. */
  readonly subscribe = (listener: () => void): (() => void) => {
    const leave = this.state.subscribe(listener);
    if (this.state.listening() === 1) {
      this.wake();
    }
    return () => {
      leave();
      if (this.state.listening() === 0) {
        this.sleep();
      }
    };
  };

  /** Names the rows and the subtitles it loads in the language of `t`. */
  relabel(t: Translate): void {
    this.deps = { ...this.deps, t };
    this.state.relabel(t);
  }

  /** Where the title on the TV is now, in ms of the title. Bound. */
  readonly position = (): number => this.state.position();

  /** The row of the device a session is open with, or null. Bound. */
  readonly connectedRow = (): DeviceId | null => connectedRowId(this.state.snapshot);

  /** The title this sender put on the TV, or null. Bound. */
  readonly title = (): ItemId | null => this.state.casting?.item.id ?? null;

  /** Opens a session with the row's device, or the browser's chooser for the
   *  chooser row. Asks the bridge before it returns, so a browser sees the
   *  press. Resolves whether a session is open. */
  connect(receiverId: string): Promise<boolean> {
    const { snapshot } = this.state;
    if (connectedRowId(snapshot) === receiverId) {
      return Promise.resolve(true);
    }
    return this.bridge.connect(deviceOfRow(snapshot, receiverId)?.id).catch(() => false);
  }

  /** Starts `itemId` at `startMs` on the row's device, opening a session first
   *  when none is. */
  async play(receiverId: string, itemId: ItemId, startMs: number): Outcome {
    if (!(await this.connect(receiverId))) {
      return 'cast.notChosen';
    }
    return this.start(itemId, startMs);
  }

  /** Carries out an order on the title this sender put on the TV. */
  async send(command: CastCommand): Outcome {
    const failure = await runGoogleCastCommand(this.control, command);
    if (!failure) {
      this.saver.answered();
    }
    return failure;
  }

  private wake(): void {
    this.unsubscribe = this.bridge.subscribe(() => this.onSnapshot());
    this.onSnapshot();
    this.setCasting(this.state.casting);
  }

  private sleep(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.saver.stop();
    this.picture.stop();
  }

  private controlFor(): GoogleCastControl {
    const { state } = this;
    return {
      bridge: this.bridge,
      casting: () => state.casting,
      media: () => state.snapshot.media,
      position: () => state.position(),
      playing: () => state.playing(),
      now: () => this.now(),
      hold: (held) => state.hold(held),
      patch: (change) => state.patch(change),
      save: () => this.saveAt(state.position()),
      reload: (change) => this.reload(change),
      start: (itemId, positionMs) => this.start(itemId, positionMs),
      next: () => this.next(),
      stop: () => this.stop(),
    };
  }

  private onSnapshot(): void {
    const next = this.bridge.snapshot();
    if (next === this.state.snapshot) {
      return;
    }
    this.state.snapshot = next;
    this.hear();
    this.state.changed();
  }

  private hear(): void {
    const { casting, pending, snapshot } = this.state;
    if (!casting || pending) {
      return;
    }
    this.saver.look();
    const heard = hear(snapshot, casting.item.id);
    if (heard.kind === 'report') {
      this.onReport(casting, heard.media);
    } else if (heard.kind === 'ended') {
      this.onEnded(casting, heard.reason);
    } else if (heard.kind !== 'quiet') {
      this.finish(this.state.position());
    }
  }

  private onReport(casting: Casting, media: GoogleCastMediaStatus): void {
    const { state } = this;
    const heard = afterReport({ casting, was: state.playhead, media, now: this.now() });
    this.saver.hear(heard.playhead);
    if (heard.saveAt !== null) {
      this.saveAt(heard.saveAt);
    }
    state.casting = heard.casting;
    state.playhead = heard.playhead;
    if (!isOnItsWay(media)) {
      this.picture.stop();
    }
    if (heard.showTrack !== null) {
      void this.bridge.setActiveTracks([heard.showTrack]).catch(() => undefined);
    }
  }

  private onEnded(casting: Casting, reason: 'finished' | 'cancelled' | 'error'): void {
    if (reason === 'finished') {
      this.saver.answered();
      this.finish(casting.item.durationMs ?? this.state.position());
      return;
    }
    if (reason === 'cancelled' || !this.canStepDown(casting)) {
      this.finish(this.state.position());
      if (reason === 'error') {
        this.onFailure('cast.failed');
      }
      return;
    }
    const { item, choice } = casting;
    const atSec = this.state.position() / 1000;
    const rung = rungBelow(item, casting.rung);
    void this.put({ item, choice, atSec, rung, paused: false }).then(
      (failure) => failure && this.onFailure(failure),
    );
  }

  private onLate(): void {
    const { casting } = this.state;
    if (casting) {
      this.onEnded(casting, 'error');
      this.state.changed();
    }
  }

  private canStepDown(casting: Casting): boolean {
    const { playedAt } = casting;
    const settled = playedAt !== null && this.now() - playedAt >= SETTLED_MS;
    return !settled && hasRungBelow(casting);
  }

  private finish(positionMs: number): void {
    this.saveAt(positionMs);
    this.setCasting(null);
  }

  private setCasting(casting: Casting | null): void {
    const { state } = this;
    state.casting = casting;
    this.picture.follow(casting);
    if (!casting) {
      this.saver.stop();
      return;
    }
    this.saver.start(() => {
      const on = state.pending ? null : state.casting;
      return on && { item: on.item, positionMs: state.position(), playing: state.playing() };
    });
  }

  private saveAt(positionMs: number): void {
    const item = this.state.casting?.item;
    if (item) {
      this.saver.rest(item, positionMs);
    }
  }

  private async put(intent: LoadIntent): Outcome {
    this.loads += 1;
    const load = this.loads;
    this.picture.stop();
    this.state.pending = intent;
    this.state.hold({ positionMs: Math.round(intent.atSec * 1000), playing: false });
    await this.client.refreshSession().catch(() => undefined);
    const current = () => load === this.loads;
    const loader = { bridge: this.bridge, deps: this.deps, current };
    const loaded = await loadDown(loader, intent).catch(() => null);
    if (!current()) {
      return null;
    }
    this.state.pending = null;
    return this.settle(loaded, intent);
  }

  private async settle(loaded: Casting | null, { paused }: LoadIntent): Outcome {
    this.saver.answered();
    this.setCasting(loaded);
    const device = this.state.snapshot.connected?.id;
    if (loaded && device) {
      this.rungs.set(device, loaded.rung);
    }
    this.hear();
    this.state.changed();
    if (!loaded) {
      return 'cast.failed';
    }
    if (paused) {
      await this.bridge.pause().catch(() => undefined);
    }
    return null;
  }

  private reload({ atMs, choice, paused = !this.state.playing() }: GoogleCastReload): Outcome {
    const from = this.state.pending ?? this.state.casting;
    if (!from) {
      return NOTHING_CAST;
    }
    const { item, rung } = from;
    const chosen = { ...from.choice, ...choice };
    return this.put({ item, rung, choice: chosen, atSec: atMs / 1000, paused });
  }

  private async start(itemId: ItemId, startMs: number): Outcome {
    const item = await fetchItem(this.client, itemId);
    if (typeof item === 'string') {
      return item;
    }
    this.saveAt(this.state.position());
    const rung = this.rungs.get(this.state.snapshot.connected?.id ?? '') ?? 0;
    const choice = await openingChoice(this.client, item);
    return this.put({ item, choice, atSec: startMs / 1000, rung, paused: false });
  }

  private async next(): Outcome {
    const casting = this.state.casting;
    if (!casting) {
      return 'cast.failed';
    }
    const following = await this.client.playback.nextEpisode(casting.item.id).catch(() => null);
    return following ? this.start(following.id, 0) : 'cast.failed';
  }

  private async stop(): Outcome {
    this.loads += 1;
    this.state.pending = null;
    this.finish(this.state.position());
    this.state.changed();
    try {
      await this.bridge.end();
      return null;
    } catch {
      return 'cast.failed';
    }
  }
}
