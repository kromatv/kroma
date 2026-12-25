import type { CastReceiver } from '@kromatv/client/cast';
import type { Translate } from '@kromatv/i18n';
import type { GoogleCastSnapshot } from './bridge';
import { type Casting, countedPosition, type Playhead } from './casting';
import type { LoadIntent } from './loader';
import { Listeners } from './listeners';
import { type GoogleCastShown, googleCastRows } from './rows';
import { isOnItsWay } from './status';

/** What a Google Cast session knows at one moment: the bridge's last
 *  snapshot, the title on the TV, the one on its way there, and the playhead.
 *  It draws the rows from them and tells its listeners when they move. */
export class GoogleCastState {
  snapshot: GoogleCastSnapshot;
  casting: Casting | null = null;
  pending: LoadIntent | null = null;
  playhead: Playhead | null = null;
  private rows: CastReceiver[];
  private readonly listeners = new Listeners();
  private t: Translate;
  private readonly now: () => number;

  constructor(snapshot: GoogleCastSnapshot, t: Translate, now: () => number) {
    this.snapshot = snapshot;
    this.t = t;
    this.now = now;
    this.rows = this.drawRows();
  }

  receivers(): CastReceiver[] {
    return this.rows;
  }

  subscribe(listener: () => void): () => void {
    return this.listeners.add(listener);
  }

  listening(): number {
    return this.listeners.size;
  }

  relabel(t: Translate): void {
    if (t === this.t) {
      return;
    }
    this.t = t;
    this.changed();
  }

  changed(): void {
    this.rows = this.drawRows();
    this.listeners.notify();
  }

  /** The title on its way to the TV, else the one on it. */
  shown(): GoogleCastShown | null {
    return this.pending ?? this.casting;
  }

  /** Where the title is now, in ms of the title. */
  position(): number {
    const durationMs = this.shown()?.item.durationMs ?? null;
    return countedPosition(this.playhead, durationMs, this.now());
  }

  /** Whether the title plays or is meant to: one on its way counts, unless it
   *  is to wait there. */
  playing(): boolean {
    if (this.pending) {
      return !this.pending.paused;
    }
    const { media } = this.snapshot;
    const starting = media !== null && isOnItsWay(media) && this.casting?.pausedAt === null;
    return Boolean(this.playhead?.playing) || starting;
  }

  hold(held: Omit<Playhead, 'at'>): void {
    this.playhead = { ...held, at: this.now() };
    this.changed();
  }

  patch(change: Partial<Casting>): void {
    if (this.casting) {
      this.casting = { ...this.casting, ...change };
      this.changed();
    }
  }

  private drawRows(): CastReceiver[] {
    return googleCastRows({
      snapshot: this.snapshot,
      shown: this.shown(),
      playhead: this.playhead,
      loading: this.pending !== null,
      t: this.t,
    });
  }
}
