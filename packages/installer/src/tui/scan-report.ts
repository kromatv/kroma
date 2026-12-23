import { platformFor } from '../platforms/registry';
import { isReady, runtimeLabel, type Television } from '../shared/television';
import type { LiveMultiselect } from './live-multiselect';
import type { LiveOption } from './live-multiselect-frame';

// A sweep reports progress once per host, which is a hundred redraws a pass for
// a line that says the same thing. The terminal keeps every one of them.
const REDRAW_MS = 150;
const QUIET_ROUNDS_BEFORE_NOTICE = 2;
const WHY_SILENT = 'a TV that has not answered by now is off, or its developer mode is off';

type Doing =
  | 'scanning'
  | `scanning ${number}%`
  | 'scanning again'
  | 'nothing new'
  | 'stopped looking';

/** The status line of a scan that has only just begun. */
export function firstStatus(platforms?: readonly string[]): string {
  return statusLine('scanning', 0, kindOf(platforms));
}

/** Keeps the picker told of what a running scan does and finds. */
export class ScanReport {
  readonly found = new Map<string, Television>();
  private readonly kind: string;
  private doing: Doing = 'scanning';
  private round = 1;
  private quietRounds = 0;
  private foundBeforeRound = 0;
  private drawn = '';
  private drawnAt = 0;

  constructor(
    private readonly picker: LiveMultiselect<string>,
    platforms?: readonly string[],
  ) {
    this.kind = kindOf(platforms);
  }

  startRound(round: number): void {
    this.round = round;
    if (round > 1) {
      this.sumUpRound();
    }
    this.foundBeforeRound = this.found.size;
    this.draw();
  }

  progress(done: number, total: number): void {
    if (this.round > 1) {
      return;
    }
    this.doing = `scanning ${Math.floor((done / total) * 100)}%`;
    if (this.status() !== this.drawn && performance.now() - this.drawnAt >= REDRAW_MS) {
      this.draw();
    }
  }

  add(tv: Television): void {
    this.found.set(tv.host, tv);
    this.picker.upsert(asOption(tv));
    if (this.doing === 'nothing new') {
      this.doing = 'scanning again';
    }
    this.draw();
  }

  stop(): void {
    this.doing = 'stopped looking';
    this.draw();
  }

  private sumUpRound(): void {
    const fresh = this.found.size > this.foundBeforeRound;
    this.quietRounds = fresh ? 0 : this.quietRounds + 1;
    this.doing = fresh ? 'scanning again' : 'nothing new';
    if (this.quietRounds === QUIET_ROUNDS_BEFORE_NOTICE) {
      this.picker.notice(WHY_SILENT);
    }
  }

  private status(): string {
    return statusLine(this.doing, this.found.size, this.kind);
  }

  private draw(): void {
    this.drawn = this.status();
    this.drawnAt = performance.now();
    this.picker.status(this.drawn);
  }
}

function asOption(tv: Television): LiveOption<string> {
  const parts = [tv.vendor, runtimeLabel(tv.runtime), state(tv)];
  return {
    value: tv.host,
    label: `${tv.name}  ${tv.host}`,
    hint: parts.filter((part) => part !== '').join(' · '),
    disabled: !tv.sideloadable,
    ticked: isReady(tv),
  };
}

function state(tv: Television): string {
  if (!tv.sideloadable) {
    return 'takes no app';
  }
  if (tv.nextStep) {
    return tv.nextStep;
  }
  return tv.developerMode === 'on' ? 'ready' : platformFor(tv.platform).notReadyHint;
}

function kindOf(platforms?: readonly string[]): string {
  const [only] = platforms ?? [];
  return platforms?.length === 1 && only ? `${platformFor(only).label} TV` : 'TV';
}

function statusLine(doing: Doing, found: number, kind: string): string {
  if (found === 0) {
    return `${doing} · no ${kind} yet`;
  }
  return `${doing} · ${found} ${kind}${found === 1 ? '' : 's'}`;
}
