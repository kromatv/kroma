import { expect, it } from 'vitest';
import { inkOf, shadeOf, typedInk } from './ink-space';

it.each([
  ['#FF0000', { hue: 0, depth: 1, light: 1 }],
  ['#00FF00', { hue: 120, depth: 1, light: 1 }],
  ['#0000FF', { hue: 240, depth: 1, light: 1 }],
  ['#FF00FF', { hue: 300, depth: 1, light: 1 }],
  ['#000000', { hue: 0, depth: 0, light: 0 }],
  ['#FFFFFF', { hue: 0, depth: 0, light: 1 }],
])('places %s on the picker', (ink, shade) => {
  expect(shadeOf(ink)).toEqual(shade);
  expect(inkOf(shade)).toBe(ink);
});

it.each(['#3F5EFB', '#8E2DE2', '#18181B', '#D97706', '#0D9488'])('comes back to %s', (ink) => {
  expect(inkOf(shadeOf(ink))).toBe(ink);
});

it.each([
  ['#3f5efb', '#3F5EFB'],
  [' 3F5EFB ', '#3F5EFB'],
  ['#3f5', '#33FF55'],
  ['3f5e', null],
  ['blue', null],
  ['', null],
])('reads %j as %s', (typed, ink) => {
  expect(typedInk(typed)).toBe(ink);
});
