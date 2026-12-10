import type { Bridge, Placed, Rule } from './api.gen';

/** The three steps to lights that follow a film, each done or not. */
export interface Setup {
  paired: boolean;
  placed: boolean;
  dressed: boolean;
}

/** How far an account has come: a bridge paired, a television given a room,
 *  and a room told what its lights do. */
export function setupOf(
  bridge: Bridge | null,
  devices: readonly Placed[],
  rules: readonly Rule[],
): Setup {
  return {
    paired: bridge !== null,
    placed: devices.some((device) => Boolean(device.room)),
    dressed: rules.length > 0,
  };
}

/** The first step left, counted from 1, or null once all three are done. */
export function nextStep(setup: Setup): number | null {
  const left = [setup.paired, setup.placed, setup.dressed].indexOf(false);
  return left === -1 ? null : left + 1;
}
