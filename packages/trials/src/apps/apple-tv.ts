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

/** The Apple TV app, on a simulated Apple TV. */
export class AppleTv extends AppleApp implements Television {
  readonly name = 'Apple TV';
  protected readonly model: AppleDevice = { system: 'tvOS', model: /^Apple TV 4K.*1080p/ };

  press(...keys: readonly RemoteKey[]): Promise<void> {
    return inTurn(keys, (key) =>
      this.held().driver.tell('/wda/pressButton', { name: BUTTONS[key] }),
    );
  }
}
