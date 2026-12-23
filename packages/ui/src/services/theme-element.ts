import { FADE_IN_MS, FADE_OUT_MS, TARGET_VOLUME } from '#ui/lib/theme-audio';
import { fadeVolume } from './volume-fade';

const MUTE_MS = 250;
const UNMUTE_MS = 400;

const nothing = () => {};

/** Runs `then` once `audio` plays, and never when the browser refuses it. An old
 *  engine's `play()` returns nothing, and is playing already. */
function playThen(audio: HTMLAudioElement, then: () => void): void {
  const playing: Promise<void> | undefined = audio.play();
  if (playing === undefined) {
    then();
    return;
  }
  playing.then(then).catch(nothing);
}

/** One theme looping on an audio element, quiet until it is told to start. */
export class ThemeElement {
  readonly #audio: HTMLAudioElement;
  #stopFade = nothing;
  #left = false;

  constructor(audio: HTMLAudioElement) {
    this.#audio = audio;
    this.#audio.loop = true;
    this.#audio.preload = 'auto';
    this.#audio.volume = 0;
  }

  get paused(): boolean {
    return this.#audio.paused;
  }

  start(): void {
    playThen(this.#audio, () => this.#fadeTo(TARGET_VOLUME, FADE_IN_MS));
  }

  mute(): void {
    this.#fadeTo(0, MUTE_MS, () => this.#audio.pause());
  }

  unmute(): void {
    playThen(this.#audio, nothing);
    this.#fadeTo(TARGET_VOLUME, UNMUTE_MS);
  }

  /** Fades out and stops for good, on a timer that outlives the page. */
  leave(): void {
    this.#fadeTo(0, FADE_OUT_MS, () => this.#audio.pause());
    this.#left = true;
  }

  #fadeTo(to: number, ms: number, onEnd?: () => void): void {
    if (this.#left) {
      return;
    }
    const audio = this.#audio;
    this.#stopFade();
    this.#stopFade = fadeVolume(
      { from: audio.volume, to, ms },
      (level) => {
        audio.volume = level;
      },
      onEnd,
    );
  }
}
