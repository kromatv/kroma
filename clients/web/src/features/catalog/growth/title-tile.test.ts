// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { POSTER, tile } from './tiles.fixture';
import { pressedTile, tileOf } from './title-tile';

const HEAT = '/movies/heat';
const LAST = { src: '/heat.jpg', box: POSTER };

afterEach(() => {
  document.body.replaceChildren();
});

describe('the picture that was pressed', () => {
  it('is the largest one of the control the press landed in', () => {
    const logo = { ...POSTER, width: 40, height: 20 };
    const control = tile({ path: HEAT, pictures: { '/logo.png': logo, '/heat.jpg': POSTER } });

    const pressed = pressedTile(control.firstElementChild);

    expect(pressed).toEqual({ src: expect.stringContaining('/heat.jpg'), box: POSTER });
  });

  it('is none for a button, whose picture is too small to follow', () => {
    const control = tile({ pictures: { '/icon.png': { ...POSTER, height: 24 } } });

    expect(pressedTile(control)).toBeNull();
  });

  it('is none outside a control', () => {
    expect(pressedTile(document.body)).toBeNull();
    expect(pressedTile(null)).toBeNull();
  });
});

describe('the tile a title goes back to', () => {
  it('is the nearest to where it was, of all the pictures that lead to the title', () => {
    const near = { ...POSTER, top: POSTER.top - 20 };
    tile({ path: HEAT, pictures: { '/far.jpg': { ...POSTER, top: 20 } } });
    tile({ path: HEAT, pictures: { '/near.jpg': near } });
    tile({ path: '/movies/ali', pictures: { '/ali.jpg': POSTER } });
    tile({ path: HEAT, pictures: {} });

    expect(tileOf(HEAT, LAST)).toEqual({ src: expect.stringContaining('/near.jpg'), box: near });
  });

  it('is none when the title is there but out of view', () => {
    tile({ path: HEAT, pictures: { '/heat.jpg': { ...POSTER, top: 5000 } } });

    expect(tileOf(HEAT, LAST)).toBeNull();
  });

  it.each([
    ['below the window', { top: innerHeight }],
    ['above it', { top: -POSTER.height }],
    ['past its right side', { left: innerWidth }],
    ['past its left side', { left: -POSTER.width }],
  ])('is none when the title ends right %s', (_, place) => {
    tile({ path: HEAT, pictures: { '/heat.jpg': { ...POSTER, ...place } } });

    expect(tileOf(HEAT, LAST)).toBeNull();
  });

  it('is there as long as a part of it is in view', () => {
    const corner = { ...POSTER, top: 1 - POSTER.height, left: 1 - POSTER.width };
    tile({ path: HEAT, pictures: { '/heat.jpg': corner } });

    expect(tileOf(HEAT, LAST)?.box).toEqual(corner);
  });

  it('is where it was when the tile is a button', () => {
    tile({ pictures: { '/heat.jpg': POSTER } });

    expect(tileOf(HEAT, LAST)).toBe(LAST);
  });
});
