import type { MemberReport, ReportedMemberState } from '@kromatv/client/together';
import { repeat, type Schedule } from './timing';

const BEAT_MS = 15_000;

interface MemberReporterOptions {
  send: (report: MemberReport) => void;
  seq: () => number;
  schedule: Schedule;
}

/** What one member says about its player: `loading` on `start()`, every change
 * of state, and a beat of the current state every 15 s, each with the room's
 * `seq` it answers. `answer()` says the current state again for a `seq` it has
 * not been said for. */
export class MemberReporter {
  private readonly options: MemberReporterOptions;
  private current: ReportedMemberState = 'loading';
  private saidSeq = -1;
  private cancelBeat: (() => void) | null = null;

  constructor(options: MemberReporterOptions) {
    this.options = options;
  }

  start(): void {
    this.stop();
    this.cancelBeat = repeat(this.options.schedule, BEAT_MS, () => this.say());
    this.say();
  }

  state(): ReportedMemberState {
    return this.current;
  }

  set(state: ReportedMemberState): void {
    if (state !== this.current) {
      this.current = state;
      this.say();
    }
  }

  answer(): void {
    if (this.options.seq() !== this.saidSeq) {
      this.say();
    }
  }

  stop(): void {
    this.cancelBeat?.();
    this.cancelBeat = null;
  }

  private say(): void {
    if (this.cancelBeat === null) {
      return;
    }
    this.saidSeq = this.options.seq();
    this.options.send({ state: this.current, seq: this.saidSeq });
  }
}
