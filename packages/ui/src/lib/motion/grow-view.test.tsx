import { render } from '@testing-library/react';
import { Text } from 'react-native';
import { expect, it } from 'vitest';
import { ease } from './ease';
import { GrowView } from './grow-view.component';

const TILE = { left: 600, top: 300, width: 240, height: 360, radius: 16 };
const STAGE = { width: 1920, height: 1080 };

const picture = (at: { open: boolean }) => (
  <GrowView box={TILE} {...at} size={STAGE} ms={400} easing={ease.turn}>
    <Text>picture</Text>
  </GrowView>
);

const glides = (root: Element) =>
  [...root.querySelectorAll<HTMLElement>('div')].filter(
    ({ style }) => style.transitionProperty !== '' && style.transform !== '',
  );

const moves = (root: Element) => glides(root).map(({ style }) => style.transform);

function cornersOf(root: Element) {
  const corners = [...root.querySelectorAll<HTMLElement>('div')].find(
    ({ style }) => style.transitionProperty === 'opacity',
  );
  const { opacity, transitionDuration, transitionDelay } = corners?.style ?? {};
  return { opacity, transitionDuration, transitionDelay };
}

it('shows the picture through its tile, then whole', () => {
  const { container, rerender } = render(picture({ open: false }));
  const shut = moves(container).slice(0, 3);

  rerender(picture({ open: true }));

  expect(shut).toEqual([
    'translateX(600px) translateY(300px) scale(1)',
    'translateX(-1680px) translateY(-720px) scale(1)',
    'translateX(840px) translateY(360px) scale(0.3333333333333333)',
  ]);
  expect(moves(container).slice(0, 3)).toEqual(
    Array(3).fill('translateX(0px) translateY(0px) scale(1)'),
  );
});

it('has a corner follow each corner of the tile, a third of the size it grows to', () => {
  const { container } = render(picture({ open: false }));

  const corners = moves(container).slice(3);

  expect(corners).toHaveLength(4);
  expect(corners.every((move) => move.endsWith('scale(0.3333333333333333)'))).toBe(true);
});

it('fills its corners as it reaches its full size, and has them back at once', () => {
  const { container, rerender } = render(picture({ open: true }));
  const filled = cornersOf(container);

  rerender(picture({ open: false }));

  expect(filled).toEqual({
    opacity: '0',
    transitionDuration: '200ms',
    transitionDelay: '200ms',
  });
  expect(cornersOf(container)).toMatchObject({ opacity: '1', transitionDuration: '0ms' });
});

it('moves and fades only, for the time it is given', () => {
  const { container } = render(picture({ open: true }));

  const moved = glides(container);

  expect(moved.map(({ style }) => style.transitionProperty)).toEqual(
    Array(7).fill('transform, opacity'),
  );
  expect(moved.map(({ style }) => style.transitionDuration)).toEqual(Array(7).fill('400ms'));
});
