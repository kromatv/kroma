import { expect, it, vi } from 'vitest';

const host = vi.hoisted(() => ({ turns: false }));
vi.mock('#ui/lib/pointer/wheel-host', () => ({ scrollersTurn: () => host.turns }));

const { createHandScroll } = await import('./hand-scroll');

it.each([true, false])('knows a hand on an app only where its scrollers turn: %s', (turns) => {
  host.turns = turns;
  const hand = createHandScroll('y');

  hand.move({ offset: 120, viewport: 400, content: 2000 });

  expect(hand.taken()).toBe(turns);
});
