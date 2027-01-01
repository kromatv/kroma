import { setTimeout } from 'node:timers/promises';
import { inTurn } from '../in-turn';
import type { RemoteKey, Television } from './app';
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

/** The presses that write `letters` on the line of letters Apple draws, whose frame starts on `a`. */
export function letterKeys(letters: string): RemoteKey[] {
  const places = Array.from(letters, (letter) => letter.charCodeAt(0) - 'a'.charCodeAt(0));
  return places.flatMap((place, at): RemoteKey[] => {
    const moves = place - (places[at - 1] ?? 0);
    const way = moves > 0 ? 'Right' : 'Left';
    return Array.from({ length: Math.abs(moves) }, (): RemoteKey => way).concat('Enter');
  });
}

/** The Apple TV app, on a simulated Apple TV. */
export class AppleTv extends AppleApp implements Television {
  readonly name = 'Apple TV';
  protected readonly model: AppleDevice = { system: 'tvOS', model: /^Apple TV 4K.*1080p/ };

  press(...keys: readonly RemoteKey[]): Promise<void> {
    return inTurn(keys, (key) =>
      this.held().driver.tell('/wda/pressButton', { name: BUTTONS[key] }),
    );
  }

  async search(letters: string): Promise<void> {
    const at = Date.now();
    for (const key of letterKeys(letters)) {
      await this.press(key);
      if (key === 'Enter') {
        await setTimeout(1000);
        await this.picture(`trials/apple-tv/letter-${at}-${Date.now() - at}.png`);
      }
    }
    for (const duration of [0.1, 0.4]) {
      await this.held().driver.tell('/wda/pressButton', { name: 'select', duration });
      await setTimeout(1000);
      await this.picture(`trials/apple-tv/letter-${at}-held-${duration}.png`);
    }
  }
}
