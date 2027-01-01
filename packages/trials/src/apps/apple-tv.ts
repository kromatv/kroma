import { setTimeout } from 'node:timers/promises';
import { inTurn } from '../in-turn';
import type { MoreHands, RemoteKey, Television } from './app';
import { AppleApp } from './apple-app';
import type { AppleDevice } from './apple-simulator';

const BUTTONS: Record<RemoteKey, string> = {
  Up: 'up',
  Down: 'down',
  Left: 'left',
  Right: 'right',
  Enter: 'select',
  Back: 'menu',
  PlayPause: 'playpause',
};

const AWAY_MS = 3000;
const BACK_MS = 2000;
const BEFORE_A = 2;
const KEYS_OF_LINE = 29;
const BESIDE_LETTERS: Readonly<Record<string, number>> = { ' ': -1, '\b': 26 };

/** The presses that write `letters` on the line of letters Apple draws, whose frame starts on `a`.
 * The space is before the letters, and what takes one away, `\b` here, after them. */
export function letterKeys(letters: string): RemoteKey[] {
  const places = Array.from(
    letters,
    (letter) => BESIDE_LETTERS[letter] ?? letter.charCodeAt(0) - 'a'.charCodeAt(0),
  );
  return places.flatMap((place, at): RemoteKey[] => {
    const moves = place - (places[at - 1] ?? 0);
    const way = moves > 0 ? 'Right' : 'Left';
    return Array.from({ length: Math.abs(moves) }, (): RemoteKey => way).concat('Enter');
  });
}

/** The Apple TV app, on a simulated Apple TV. */
export class AppleTv extends AppleApp implements Television {
  readonly name = 'Apple TV';
  readonly more: MoreHands = {
    hold: (key, ms) => this.button({ name: BUTTONS[key], duration: ms / 1000 }),
    leaveAndReturn: () => this.leaveAndReturn(),
    type: (text) => this.write(text),
  };
  protected readonly model: AppleDevice = { system: 'tvOS', model: /^Apple TV 4K.*1080p/ };

  press(...keys: readonly RemoteKey[]): Promise<void> {
    return inTurn(keys, (key) => this.button({ name: BUTTONS[key] }));
  }

  search(letters: string): Promise<void> {
    return this.press(...letterKeys(letters));
  }

  private async button(pressed: { name: string; duration?: number }): Promise<void> {
    await this.held().driver.tell('/wda/pressButton', pressed);
  }

  private write(text: string): Promise<void> {
    const toStart = Array.from({ length: KEYS_OF_LINE }, (): RemoteKey => 'Left');
    const toA = Array.from({ length: BEFORE_A }, (): RemoteKey => 'Right');
    return this.press(...toStart, ...toA, ...letterKeys(text));
  }

  private async leaveAndReturn(): Promise<void> {
    await this.button({ name: 'home' });
    await setTimeout(AWAY_MS);
    this.held().device.launch();
    await setTimeout(BACK_MS);
  }
}
