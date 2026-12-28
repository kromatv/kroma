import { expect, it } from 'vitest';
import { GROUNDS, groundCalled } from './grounds';
import { Ground } from './icon-design';
import { inkOn } from './ink-on';

it('offers only grounds an icon accepts, each under its own name', () => {
  const names = new Set(GROUNDS.map(({ id }) => id));

  expect(names.size).toBe(GROUNDS.length);
  for (const { ground } of GROUNDS) {
    expect(Ground.parse(ground)).toEqual(ground);
  }
});

it('finds a ground by its name', () => {
  expect(groundCalled('crimson')).toEqual({ kind: 'plain', ink: '#DC2626' });
  expect(groundCalled('aurora')).toEqual({
    kind: 'linear',
    stops: [
      { ink: '#00C9FF', at: 0 },
      { ink: '#92FE9D', at: 0.5 },
      { ink: '#F9F871', at: 1 },
    ],
    angle: 160,
  });
  expect(groundCalled('nothing')).toBeUndefined();
});

it.each([
  ['crimson', '#FFFFFF'],
  ['iris', '#FFFFFF'],
  ['paper', '#18181B'],
  ['aurora', '#18181B'],
])('writes on %s in %s', (id, ink) => {
  const ground = groundCalled(id);

  expect(ground && inkOn(ground)).toBe(ink);
});
