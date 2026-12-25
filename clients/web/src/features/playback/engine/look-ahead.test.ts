import { expect, it } from 'vitest';
import { lookAhead } from '#web/features/playback/engine/look-ahead';

type Heard = Parameters<Parameters<typeof lookAhead>[0]['addEventListener']>[0];

const SOON = { manifest: { updatePeriod: 2 } };
const AS_IT_SAYS_ITSELF = { manifest: { updatePeriod: -1 } };

function fakePlayer() {
  const heard = new Map<Heard, () => void>();
  const configured: unknown[] = [];
  return {
    configured,
    says: (what: Heard) => heard.get(what)?.(),
    configure: (config: Record<string, unknown>) => configured.push(config) > 0,
    addEventListener: (type: Heard, listener: () => void) => heard.set(type, listener),
  };
}

it('asks what follows the beginning as soon as the first piece of it is in, once', () => {
  const player = fakePlayer();
  lookAhead(player, () => false);
  const before = [...player.configured];

  player.says('segmentappended');
  player.says('segmentappended');

  expect([before, player.configured]).toEqual([[], [SOON]]);
});

it('leaves the pace to the player once the server is far enough ahead', () => {
  const player = fakePlayer();
  lookAhead(player, () => false);
  player.says('segmentappended');
  const pace = () => {
    player.says('manifestupdated');
    return player.configured.at(-1);
  };

  const paces = [pace(), pace(), pace(), pace(), pace(), pace()];

  expect(paces).toEqual([SOON, SOON, SOON, SOON, AS_IT_SAYS_ITSELF, AS_IT_SAYS_ITSELF]);
  expect(player.configured).toHaveLength(2);
});

it('leaves a player alone that has been taken off', () => {
  const player = fakePlayer();
  lookAhead(player, () => true);

  player.says('segmentappended');

  expect(player.configured).toEqual([]);
});
