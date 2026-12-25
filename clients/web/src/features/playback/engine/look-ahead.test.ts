import { expect, it } from 'vitest';
import { lookAhead } from '#web/features/playback/engine/look-ahead';

type Heard = Parameters<Parameters<typeof lookAhead>[0]['addEventListener']>[0];

const AT_ONCE = { manifest: { updatePeriod: 0 } };
const TWO_TOGETHER = { streaming: { segmentPrefetchLimit: 2 } };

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

it('asks what follows the beginning as soon as the beginning has been read', () => {
  const player = fakePlayer();
  lookAhead(player, () => false);
  const before = [...player.configured];

  player.says('manifestparsed');

  expect([before, player.configured]).toEqual([[], [AT_ONCE]]);
});

it('asks for two pieces at a time once it knows what follows, and says so once', () => {
  const player = fakePlayer();
  lookAhead(player, () => false);
  player.says('manifestparsed');

  player.says('manifestupdated');
  player.says('manifestupdated');

  expect(player.configured).toEqual([AT_ONCE, TWO_TOGETHER]);
});

it('leaves a player alone that has been taken off', () => {
  const player = fakePlayer();
  lookAhead(player, () => true);

  player.says('manifestparsed');
  player.says('manifestupdated');

  expect(player.configured).toEqual([]);
});
