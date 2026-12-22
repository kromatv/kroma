import type { TvEngine } from './engine';

/** A paused engine at the start of a two-hour title, that plays, pauses and
 * takes a seek without moving; the test moves it, and hears each seek through
 * `onSeek`. */
export class StubEngine implements TvEngine {
  readonly kind = 'video';
  at = 0;
  paused = true;
  fineRate = true;
  readonly seeks: number[] = [];
  onSeek: (absSec: number) => void = () => undefined;

  play(): void {
    this.paused = false;
  }
  pause(): void {
    this.paused = true;
  }
  isPaused(): boolean {
    return this.paused;
  }
  position(): number {
    return this.at;
  }
  duration(): number {
    return 7200;
  }
  bufferedEnd(): number | null {
    return null;
  }
  seekTo(absSec: number): void {
    this.seeks.push(absSec);
    this.onSeek(absSec);
  }
  nudge(): void {}
  restart(): void {}
  setAudioRendition(): void {}
  canChangeRate(): boolean {
    return this.fineRate;
  }
  destroy(): void {}
}
