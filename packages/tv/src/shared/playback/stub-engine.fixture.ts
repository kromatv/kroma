import type { TvEngine } from './engine';

const nothing = (): void => undefined;

/** A paused engine at the start of a two-hour title, that plays, pauses and
 * takes a seek without moving; the test moves it, and hears each seek through
 * `onSeek`. */
export class StubEngine implements TvEngine {
  readonly kind = 'video';
  at = 0;
  paused = true;
  fineRate = true;
  gain = 1;
  readonly seeks: number[] = [];
  onSeek: (absSec: number) => void = nothing;
  readonly nudge = nothing;
  readonly restart = nothing;
  readonly setAudioRendition = nothing;
  readonly setAudioFilter = nothing;
  readonly destroy = nothing;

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
  canChangeRate(): boolean {
    return this.fineRate;
  }
  setGain(gain: number): void {
    this.gain = gain;
  }
}
